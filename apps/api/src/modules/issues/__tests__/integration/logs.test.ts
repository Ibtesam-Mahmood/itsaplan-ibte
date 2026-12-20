import { describe, it, expect, beforeEach } from 'bun:test';
import { db, issueLog } from '@repo/db';
import { app, authedApi, createProject } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { addProjectMember } from '#tests/helpers/members';
import { resetDb } from '#tests/helpers/db';
import { createAgent, teamOf } from '#tests/helpers/agents';
import { getAgentById, getInternalAgentApiKey } from '#modules/agents/core/service';

// Typed work logs on an issue (GET/POST /issues/:issueId/logs, PATCH/DELETE
// /issue-logs/:logId). A log belongs to its author: only they change or delete it.

async function setup() {
  const owner = await signUpTestUser();
  const asOwner = authedApi(owner.cookie);
  await createProject(asOwner, { key: 'MKT', name: 'Marketing' });
  const view = await asOwner.projects({ projectKey: 'MKT' }).get();
  const columnId = view.data!.columns[0].id;
  const issue = (
    await asOwner.projects({ projectKey: 'MKT' }).issues.post({ columnId, title: 'Task' })
  ).data!;
  return { asOwner, columnId, issue };
}

const devLog = { kind: 'dev' as const, title: 'Parser', body: '- added `parse()`' };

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
  return { isError: result.isError === true, data: JSON.parse(result.content[0].text) };
}

describe('issue logs', () => {
  beforeEach(resetDb);

  it('creates a log and lists it newest first with its author', async () => {
    const { asOwner, issue } = await setup();
    const res = await asOwner.issues({ issueId: issue.id }).logs.post(devLog);
    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({ issueId: issue.id, ...devLog, agentRunId: null });
    expect(res.data!.authorName).toBeTruthy();
    await asOwner
      .issues({ issueId: issue.id })
      .logs.post({ kind: 'review', title: 'Review', body: 'ok' });

    const list = await asOwner.issues({ issueId: issue.id }).logs.get();
    expect(list.data!.map((l) => l.kind)).toEqual(['review', 'dev']);
  });

  it('refuses an unknown kind, an empty title and a run of no project', async () => {
    const { asOwner, issue } = await setup();
    const logs = asOwner.issues({ issueId: issue.id }).logs;
    // @ts-expect-error the kind is outside the union on purpose
    expect((await logs.post({ ...devLog, kind: 'bug' })).status).toBe(400);
    expect((await logs.post({ ...devLog, title: '' })).status).toBe(400);
    expect((await logs.post({ ...devLog, agentRunId: 999999 })).status).toBe(400);
    expect((await logs.get()).data).toEqual([]);
  });

  it('enforces the kind in the database too', async () => {
    const { issue } = await setup();
    await expect(
      db.insert(issueLog).values({ issueId: issue.id, kind: 'bug', title: 't', body: 'b' }),
    ).rejects.toThrow();
  });

  it('denies a non-member read and write with 403', async () => {
    const { issue } = await setup();
    const outsider = authedApi((await signUpTestUser()).cookie);
    expect((await outsider.issues({ issueId: issue.id }).logs.get()).status).toBe(403);
    expect((await outsider.issues({ issueId: issue.id }).logs.post(devLog)).status).toBe(403);
  });

  it('lets only the author change or delete a log', async () => {
    const { asOwner, issue } = await setup();
    const asMember = await addProjectMember(asOwner, 'MKT');
    const log = (await asMember.issues({ issueId: issue.id }).logs.post(devLog)).data!;

    // Not even a project owner touches another member's log.
    expect((await asOwner['issue-logs']({ logId: log.id }).patch({ title: 'X' })).status).toBe(403);
    expect((await asOwner['issue-logs']({ logId: log.id }).delete()).status).toBe(403);

    const patched = await asMember['issue-logs']({ logId: log.id }).patch({ kind: 'other' });
    expect(patched.data).toMatchObject({ kind: 'other', title: 'Parser' });
    expect((await asMember['issue-logs']({ logId: log.id }).delete()).status).toBe(204);
    expect((await asMember['issue-logs']({ logId: log.id }).delete()).status).toBe(404);
  });

  it('lets an agent write a dev log on a subtask over MCP, on the timeline and in the inbox', async () => {
    const { asOwner, columnId, issue } = await setup();
    const subtask = (
      await asOwner
        .projects({ projectKey: 'MKT' })
        .issues.post({ columnId, title: 'Sub', parentId: issue.id })
    ).data!;
    await asOwner.issues({ issueId: subtask.id }).watch.post();
    const created = await createAgent(asOwner, 'MKT', {
      name: 'Dev Bot',
      username: 'devbot',
      kind: 'internal',
    });
    const agent = await getAgentById(created.data!.agent.id, await teamOf(asOwner, 'MKT'));
    const key = await getInternalAgentApiKey(agent!);

    const written = await mcpCall(key, 'create_issue_log', { issueId: subtask.id, ...devLog });
    expect(written.isError).toBe(false);
    const listed = await mcpCall(key, 'list_issue_logs', { issueId: subtask.id });
    expect(listed.data).toMatchObject([{ kind: 'dev', authorName: 'Dev Bot' }]);

    const feed = await asOwner.issues({ issueId: subtask.id }).feed.get({ query: {} });
    expect(feed.data!.items[0]).toMatchObject({
      action: 'log',
      payload: { subject: { value: 'dev' }, to: { value: 'Parser' } },
    });
    const inbox = await asOwner.notifications.get({ query: {} });
    expect(inbox.data!.items).toContainEqual(
      expect.objectContaining({ type: 'logged', issueId: subtask.id, actorName: 'Dev Bot' }),
    );
  });
});
