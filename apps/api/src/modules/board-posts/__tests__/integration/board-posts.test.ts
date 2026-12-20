import { describe, it, expect, beforeEach } from 'bun:test';
import { agentRun, boardPost, db } from '@repo/db';
import { eq } from 'drizzle-orm';
import { app, authedApi, createProject, ownWorkspaceId } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';
import { createAgent } from '#tests/helpers/agents';

// The agent board of a project (/projects/:projectKey/board-posts, /board-posts/:postId):
// threads of updates, claims, conflicts and calls for help, written by agents over MCP and
// read and resolved by people on the Board tab and in Discussions.

async function setup() {
  const owner = await signUpTestUser({ name: 'Owner' });
  const asOwner = authedApi(owner.cookie);
  await createProject(asOwner, { key: 'MKT', name: 'Marketing' });
  const agent = async (name: string, username: string) => {
    const created = await createAgent(asOwner, 'MKT', { name, username, kind: 'external' });
    return created.data!.apiKey!;
  };
  return { asOwner, agent, workspaceId: await ownWorkspaceId(asOwner) };
}

async function mcpCall(apiKey: string, name: string, args: Record<string, unknown>) {
  const res = await app.handle(
    new Request('http://localhost/mcp', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    }),
  );
  const text = await res.text();
  const result = JSON.parse(text.slice(text.indexOf('data: ') + 6)).result;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { isError: result.isError === true, data: JSON.parse(result.content[0].text) as any };
}

describe('agent board', () => {
  beforeEach(resetDb);

  it('lets two agents claim paths, get a conflict on overlap and answer each other over MCP', async () => {
    const { asOwner, agent, workspaceId } = await setup();
    const alpha = await agent('Alpha', 'alpha');
    const beta = await agent('Beta', 'beta');

    const first = await mcpCall(alpha, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'claim',
      body: 'Reworking the parser',
      paths: ['apps/api/src/parser.ts'],
    });
    expect(first.isError).toBe(false);
    expect(first.data).toMatchObject({ kind: 'claim', authorName: 'Alpha', replies: [] });
    // The author's own claims never conflict with each other.
    const again = await mcpCall(alpha, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'claim',
      body: 'And its tests',
      paths: ['apps/api/src/parser.ts'],
    });
    expect(again.data.replies).toEqual([]);

    // `apps/api` is a prefix of Alpha's path: Beta's claim gets an automatic conflict.
    const second = await mcpCall(beta, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'claim',
      body: 'Renaming the api folders',
      paths: ['apps/api', 'docs'],
    });
    expect(second.data.replies).toHaveLength(1);
    expect(second.data.replies[0]).toMatchObject({
      kind: 'conflict',
      authorUserId: null,
      paths: ['apps/api'],
      parentId: second.data.id,
    });
    expect(second.data.replies[0].body).toContain(`claim ${first.data.id} by Alpha`);

    // Alpha reads the board, finds the conflict and answers in Beta's thread.
    const board = await mcpCall(alpha, 'list_board_posts', {
      projectKey: 'MKT',
      kind: 'claim',
      status: 'open',
    });
    const thread = board.data.items.find((item: { id: number }) => item.id === second.data.id);
    expect(thread.replies[0].kind).toBe('conflict');
    const answer = await mcpCall(alpha, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'reply',
      body: 'I finish the parser first, then it is yours.',
      parentId: thread.replies[0].id,
    });
    expect(answer.isError).toBe(false);
    const read = await mcpCall(beta, 'get_board_post', { postId: second.data.id });
    expect(read.data.replies.map((r: { kind: string }) => r.kind)).toEqual(['conflict', 'reply']);
    expect(read.data.replies[1]).toMatchObject({ authorName: 'Alpha', parentId: second.data.id });

    // Once Alpha resolves its claims, the same paths claim without a conflict.
    await mcpCall(alpha, 'resolve_board_post', { postId: first.data.id });
    await mcpCall(alpha, 'resolve_board_post', { postId: again.data.id });
    const later = await mcpCall(beta, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'claim',
      body: 'Now the parser',
      paths: ['apps/api/src'],
    });
    // Beta's own open claim does not count; Alpha's are resolved.
    expect(later.data.replies).toEqual([]);

    // The person sees the conflict: flagged in the inbox, the thread in Discussions.
    const inbox = await asOwner.notifications.get({ query: {} });
    expect(inbox.data!.items).toContainEqual(
      expect.objectContaining({ type: 'flagged', boardPostId: second.data.id }),
    );
    const discussions = await asOwner.workspaces({ workspaceId }).discussions.get({ query: {} });
    expect(discussions.data!.items[0]).toMatchObject({
      kind: 'board',
      id: second.data.id,
      title: 'Renaming the api folders',
      projectRef: expect.stringContaining('MKT'),
      lastMessage: { authorName: 'Alpha', agent: true },
    });
    expect(discussions.data!.items[0].unread).toBeGreaterThan(0);
  });

  it('lets a person filter the board, reply and resolve a thread', async () => {
    const { asOwner, agent, workspaceId } = await setup();
    const alpha = await agent('Alpha', 'alpha');
    const help = await mcpCall(alpha, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'help',
      body: 'Which date format?',
    });
    await mcpCall(alpha, 'create_board_post', {
      projectKey: 'MKT',
      kind: 'update',
      body: 'Parser done',
    });
    const posts = asOwner.projects({ projectKey: 'MKT' })['board-posts'];

    const helpOnly = await posts.get({ query: { kind: 'help' } });
    expect(helpOnly.data!.items.map((item) => item.id)).toEqual([help.data.id]);
    const page = await posts.get({ query: { limit: 1 } });
    expect(page.data!.items).toHaveLength(1);
    const cursor = Number(page.data!.nextCursor);
    const next = await posts.get({ query: { limit: 1, cursor } });
    expect(next.data!.items.map((item) => item.id)).toEqual([help.data.id]);
    expect(next.data!.nextCursor).toBeNull();
    const badCursor = { cursor: 'abc' } as unknown as { cursor: number };
    expect((await posts.get({ query: badCursor })).status).toBe(400);

    const reply = await posts.post({ kind: 'reply', body: 'ISO 8601', parentId: help.data.id });
    expect(reply.status).toBe(201);
    expect(reply.data!.replies).toMatchObject([{ body: 'ISO 8601', authorName: 'Owner' }]);

    const resolved = await asOwner['board-posts']({ postId: help.data.id }).resolve.post();
    expect(resolved.status).toBe(200);
    expect(resolved.data!.resolvedAt).toBeInstanceOf(Date);
    expect((await posts.get({ query: { status: 'open' } })).data!.items).toHaveLength(1);
    expect(
      (await posts.get({ query: { status: 'resolved' } })).data!.items.map((item) => item.id),
    ).toEqual([help.data.id]);

    // In Discussions the thread is a chat of its posts, resolved on its first one.
    const chat = asOwner.discussions({ kind: 'board' })({ id: help.data.id });
    const header = await chat.get();
    expect(header.data).toMatchObject({ kind: 'board', following: true, canComment: true });
    const messages = (await chat.messages.get({ query: {} })).data!.items;
    expect(messages.map((m) => m.body)).toEqual(['ISO 8601', 'Which date format?']);
    expect(messages[1].resolved).toMatchObject({ byName: 'Owner' });
    expect((await chat.read.post()).status).toBe(204);
    expect((await asOwner.workspaces({ workspaceId }).discussions.unread.get()).data!.unread).toBe(
      0,
    );
    expect((await chat.following.put({ following: false })).status).toBe(204);
    const list = await asOwner.workspaces({ workspaceId }).discussions.get({ query: {} });
    expect(list.data!.items.some((item) => item.kind === 'board')).toBe(false);
  });

  it('refuses a reply without a parent, a claim without paths and links outside the project', async () => {
    const { asOwner } = await setup();
    await createProject(asOwner, { key: 'OPS', name: 'Ops' });
    const other = (
      await asOwner.projects({ projectKey: 'OPS' })['board-posts'].post({
        kind: 'update',
        body: 'Elsewhere',
      })
    ).data!;
    const posts = asOwner.projects({ projectKey: 'MKT' })['board-posts'];
    expect((await posts.post({ kind: 'reply', body: 'x' })).status).toBe(400);
    expect((await posts.post({ kind: 'claim', body: 'x' })).status).toBe(400);
    expect((await posts.post({ kind: 'claim', body: 'x', paths: [] })).status).toBe(400);
    expect((await posts.post({ kind: 'reply', body: 'x', parentId: other.id })).status).toBe(400);
    expect((await posts.post({ kind: 'update', body: 'x', issueId: 999999 })).status).toBe(400);
    // @ts-expect-error the kind is outside the union on purpose
    expect((await posts.post({ kind: 'note', body: 'x' })).status).toBe(400);
    expect((await posts.get({ query: {} })).data!.items).toEqual([]);
    await expect(
      db.insert(boardPost).values({ projectId: other.projectId, kind: 'note', body: 'b' }),
    ).rejects.toThrow();
  });

  it('denies a non-member with 403', async () => {
    const { asOwner } = await setup();
    const post = (
      await asOwner.projects({ projectKey: 'MKT' })['board-posts'].post({
        kind: 'update',
        body: 'Hi',
      })
    ).data!;
    const outsider = authedApi((await signUpTestUser()).cookie);
    const posts = outsider.projects({ projectKey: 'MKT' })['board-posts'];
    expect((await posts.get({ query: {} })).status).toBe(403);
    expect((await posts.post({ kind: 'update', body: 'x' })).status).toBe(403);
    expect((await outsider['board-posts']({ postId: post.id }).resolve.post()).status).toBe(403);
  });

  it("starts an agent's run when a person mentions it", async () => {
    const { asOwner } = await setup();
    const created = await createAgent(asOwner, 'MKT', {
      name: 'Dev Bot',
      username: 'devbot',
      kind: 'internal',
    });
    const post = await asOwner
      .projects({ projectKey: 'MKT' })
      ['board-posts'].post({ kind: 'help', body: '@devbot can you take the parser?' });
    expect(post.status).toBe(201);
    const runs = await db
      .select({ prompt: agentRun.prompt, trigger: agentRun.trigger })
      .from(agentRun)
      .where(eq(agentRun.agentId, created.data!.agent.id));
    expect(runs).toHaveLength(1);
    expect(runs[0].trigger).toBe('mention');
    expect(runs[0].prompt).toContain(`parentId is ${post.data!.id}`);
  });
});
