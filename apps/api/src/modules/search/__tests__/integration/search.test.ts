import { describe, it, expect, beforeEach } from 'bun:test';
import { app, authedApi, createProject, ownWorkspaceId, type Api } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { joinProject } from '#tests/helpers/members';
import { resetDb } from '#tests/helpers/db';
import { createAgent, teamOf } from '#tests/helpers/agents';

// GET /workspaces/:workspaceId/search (MCP search): one ranked list over the issues, Docs pages,
// initiatives, agent board posts and work logs the caller can open.

async function setup() {
  const owner = await signUpTestUser({ name: 'Owner' });
  const asOwner = authedApi(owner.cookie);
  await createProject(asOwner, { key: 'MKT', name: 'Marketing' });
  const mkt = asOwner.projects({ projectKey: 'MKT' });
  const columnId = (await mkt.get()).data!.columns[0].id;
  const issue = (await mkt.issues.post({ columnId, title: 'Quasar launch' })).data!;
  await asOwner
    .issues({ issueId: issue.id })
    .logs.post({ kind: 'dev', title: 'Parser', body: 'Wired the quasar parser' });
  await mkt['board-posts'].post({ kind: 'update', body: 'Started the quasar rollout' });
  await mkt.documents.post({ title: 'Quasar notes' });
  await mkt.documents.post({ title: 'Quasar secret', isPrivate: true });
  await mkt.initiatives.post({ title: 'Quasar' });
  return { asOwner, workspaceId: await ownWorkspaceId(asOwner) };
}

const search = (api: Api, workspaceId: number, q: string) =>
  api.workspaces({ workspaceId }).search.get({ query: { q } });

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

const typed = (hits: { type: string; title: string }[]) =>
  hits.map((hit) => `${hit.type}:${hit.title}`).sort();

describe('GET /workspaces/:workspaceId/search', () => {
  beforeEach(resetDb);

  it('finds every type a member can open, ranked, and hides the rest', async () => {
    const { asOwner, workspaceId } = await setup();
    const member = await joinProject(asOwner, 'MKT', { name: 'Maya' });

    const res = await search(member.api, workspaceId, 'quasar');
    expect(res.status).toBe(200);
    expect(typed(res.data!)).toEqual([
      'board_post:Started the quasar rollout',
      'document:Quasar notes',
      'initiative:Quasar',
      'issue:Quasar launch',
      'log:Parser',
    ]);
    // The title equal to the query first, then the titles starting with it.
    expect(res.data!.map((hit) => hit.type).slice(0, 3)).toEqual([
      'initiative',
      'issue',
      'document',
    ]);
    expect(res.data!.find((hit) => hit.type === 'log')).toMatchObject({
      kind: 'dev',
      issueKey: expect.stringMatching(/^MKT-\d+$/),
      snippet: 'Wired the quasar parser',
    });
    // A long word also matches a typo.
    expect(typed((await search(member.api, workspaceId, 'quasr')).data!)).toContain(
      'issue:Quasar launch',
    );
    expect(typed((await search(member.api, workspaceId, 'parsr')).data!)).toEqual(['log:Parser']);

    // The owner also sees their own private page.
    expect(typed((await search(asOwner, workspaceId, 'secret')).data!)).toEqual([
      'document:Quasar secret',
    ]);
    expect((await search(member.api, workspaceId, 'secret')).data).toEqual([]);

    const outsider = authedApi((await signUpTestUser({ name: 'Out' })).cookie);
    const outside = await search(outsider, workspaceId, 'quasar');
    expect(outside.status).toBe(200);
    expect(outside.data).toEqual([]);
  });

  it('runs the same search for an agent over MCP', async () => {
    const { asOwner, workspaceId } = await setup();
    const created = await createAgent(asOwner, 'MKT', {
      name: 'Scout',
      username: 'scout',
      kind: 'external',
    });

    const res = await mcpCall(created.data!.apiKey!, 'search', { workspaceId, q: 'quasar' });
    expect(res.isError).toBe(false);
    expect(typed(res.data)).toEqual(
      expect.arrayContaining([
        'board_post:Started the quasar rollout',
        'document:Quasar notes',
        'issue:Quasar launch',
        'log:Parser',
      ]),
    );
    expect(typed(res.data)).not.toContain('document:Quasar secret');

    // With the team's MCP switch off, nothing of it is found over MCP.
    await asOwner.teams({ teamId: await teamOf(asOwner, 'MKT') }).mcp.patch({ enabled: false });
    const off = await mcpCall(created.data!.apiKey!, 'search', { workspaceId, q: 'quasar' });
    expect(off.data).toEqual([]);
  });

  it('asks only for the types given', async () => {
    const { asOwner, workspaceId } = await setup();
    const res = await asOwner
      .workspaces({ workspaceId })
      .search.get({ query: { q: 'quasar', types: 'board_post,log' } });
    expect(typed(res.data!)).toEqual(['board_post:Started the quasar rollout', 'log:Parser']);
    const bad = await asOwner
      .workspaces({ workspaceId })
      .search.get({ query: { q: 'quasar', types: 'user' } });
    expect(bad.status).toBe(400);
  });

  it('keeps an exact title among more recent matches of each type', async () => {
    const { asOwner, workspaceId } = await setup();
    const mkt = asOwner.projects({ projectKey: 'MKT' });
    const columnId = (await mkt.get()).data!.columns[0].id;
    const issueId = (await mkt.issues.post({ columnId, title: 'Other' })).data!.id;
    await mkt.documents.post({ title: 'Nebula' });
    await asOwner.issues({ issueId }).logs.post({ kind: 'dev', title: 'Nebula', body: 'b' });
    await mkt['board-posts'].post({ kind: 'update', body: 'Nebula' });
    for (let i = 0; i < 11; i++) {
      await mkt.documents.post({ title: `About the nebula ${i}` });
      await asOwner
        .issues({ issueId })
        .logs.post({ kind: 'dev', title: `About the nebula ${i}`, body: 'b' });
      await mkt['board-posts'].post({ kind: 'update', body: `About the nebula ${i}` });
    }
    const hits = typed((await search(asOwner, workspaceId, 'nebula')).data!);
    expect(hits).toEqual(
      expect.arrayContaining(['board_post:Nebula', 'document:Nebula', 'log:Nebula']),
    );
  });

  it('reads a NUL in the query as any other character', async () => {
    const { asOwner, workspaceId } = await setup();
    const res = await search(asOwner, workspaceId, 'qua\u0000sar');
    expect(res.status).toBe(200);
    expect(res.data).toEqual([]);
  });
});
