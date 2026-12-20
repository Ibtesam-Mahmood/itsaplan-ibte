import { beforeEach, describe, expect, it } from 'bun:test';
import { auth } from '@repo/auth';
import { authedApi, createProject, ownWorkspaceId } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';
import { createAgent } from '#tests/helpers/agents';
import { mcpRpc } from '#tests/helpers/mcp';
import { trackingSettled } from '#shared/request-tracker';

async function setup() {
  const owner = await signUpTestUser({ name: 'Owner' });
  const api = authedApi(owner.cookie);
  const project = (await createProject(api, { key: 'MKT', name: 'Marketing' })).data!;
  const workspaceId = await ownWorkspaceId(api);
  return { owner, api, project, workspaceId };
}

describe('audit log', () => {
  beforeEach(resetDb);

  it('records an agent write over MCP with its actor and target', async () => {
    const { api, workspaceId } = await setup();
    const created = await createAgent(api, 'MKT', {
      name: 'Bot',
      username: 'bot',
      kind: 'external',
    });
    const { agent, apiKey } = created.data!;
    const columnId = (await api.projects({ projectKey: 'MKT' }).get()).data!.columns[0].id;

    const made = await mcpRpc(apiKey!, 'tools/call', {
      name: 'create_issue',
      arguments: { projectKey: 'MKT', columnId, title: 'Secret title' },
    });
    expect(made.isError).toBeFalsy();
    const issueId = made.structuredContent.data.id;
    await mcpRpc(apiKey!, 'tools/call', {
      name: 'update_issue',
      arguments: { issueId, title: 'Renamed' },
    });

    // An audit row is written after the response is sent.
    await trackingSettled();
    const res = await api.workspaces({ workspaceId })['audit-events'].get({
      query: { agentOnly: 'true' },
    });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      total: 2,
      items: [
        {
          actor: { id: agent.userId, name: 'Bot' },
          actorIsAgent: true,
          action: 'update_issue',
          targetType: 'issues',
          targetId: String(issueId),
          via: 'mcp',
          diff: { fields: ['title'] },
        },
        {
          actor: { id: agent.userId },
          action: 'create_issue',
          targetType: 'issues',
          targetId: String(issueId),
          via: 'mcp',
        },
      ],
    });
    expect(JSON.stringify(res.data)).not.toContain('Secret title');
  });

  it('records web writes, a deleted project included, and filters them', async () => {
    const { owner, api, project, workspaceId } = await setup();
    await api.teams({ teamId: project.teamId }).patch({ name: 'Renamed', slug: 'renamed' });
    // A refused write is not recorded.
    await api.teams({ teamId: 999_999 }).patch({ name: 'Nope', slug: 'nope' });
    expect((await api.projects({ projectKey: 'MKT' }).delete()).status).toBe(204);

    await trackingSettled();
    const all = await api.workspaces({ workspaceId })['audit-events'].get({ query: {} });
    expect(all.data?.items.map((e) => [e.action, e.targetType, e.targetId, e.via])).toEqual([
      ['projects.delete', 'projects', 'MKT', 'web'],
      ['teams.update', 'teams', String(project.teamId), 'web'],
      ['projects.create', 'projects', String(project.id), 'web'],
    ]);
    expect(all.data?.items[0].actor).toMatchObject({ id: owner.userId, name: 'Owner' });

    const agents = await api.workspaces({ workspaceId })['audit-events'].get({
      query: { agentOnly: 'true' },
    });
    expect(agents.data?.total).toBe(0);
    const target = await api.workspaces({ workspaceId })['audit-events'].get({
      query: { target: 'teams' },
    });
    expect(target.data?.items.map((e) => e.action)).toEqual(['teams.update']);
    const later = await api.workspaces({ workspaceId })['audit-events'].get({
      query: { from: new Date(Date.now() + 60_000).toISOString() },
    });
    expect(later.data?.total).toBe(0);
    const actors = await api.workspaces({ workspaceId })['audit-events'].actors.options.get();
    expect(actors.data).toEqual([{ id: owner.userId, name: 'Owner', image: null }]);
  });

  it('records the reply a board post made, not its thread', async () => {
    const { api, workspaceId } = await setup();
    const posts = api.projects({ projectKey: 'MKT' })['board-posts'];
    const thread = (await posts.post({ kind: 'help', body: 'Which format?' })).data!;
    const reply = (await posts.post({ kind: 'reply', body: 'ISO', parentId: thread.id })).data!;
    await trackingSettled();
    const events = await api.workspaces({ workspaceId })['audit-events'].get({ query: {} });
    expect(events.data?.items.slice(0, 2).map((e) => [e.action, e.targetId])).toEqual([
      ['board-posts.create', String(reply.replies[0].id)],
      ['board-posts.create', String(thread.id)],
    ]);
  });

  it('stores no address a client wrote in X-Forwarded-For', async () => {
    const { api, project, workspaceId } = await setup();
    const headers = { 'x-forwarded-for': '203.0.113.7' };
    await api
      .teams({ teamId: project.teamId })
      .patch({ name: 'Renamed', slug: 'renamed' }, { headers });
    await trackingSettled();
    const events = await api.workspaces({ workspaceId })['audit-events'].get({ query: {} });
    expect(events.data?.items[0]).toMatchObject({ action: 'teams.update', ip: null });
  });

  // These routes resolve their object by id outside any project and answer without a
  // workspaceId, so only the workspace their guard notes names it.
  describe('writes resolved by id', () => {
    const actions = async (api: ReturnType<typeof authedApi>, workspaceId: number) => {
      await trackingSettled();
      return (
        await api.workspaces({ workspaceId })['audit-events'].get({ query: {} })
      ).data?.items.map((e) => [e.action, e.targetId, e.actor?.id]);
    };

    it('records the permanent delete of an initiative', async () => {
      const { owner, api, workspaceId } = await setup();
      const made = await api.projects({ projectKey: 'MKT' }).initiatives.post({ title: 'Q3' });
      const initiativeId = made.data!.id;
      expect((await api.initiatives({ initiativeId }).delete()).status).toBe(204);
      expect((await actions(api, workspaceId))?.[0]).toEqual([
        'initiatives.delete',
        String(initiativeId),
        owner.userId,
      ]);
    });

    it('records the delete of a team page', async () => {
      const { owner, api, project, workspaceId } = await setup();
      const page = await api.teams({ teamId: project.teamId }).documents.post({ title: 'Plan' });
      const documentId = page.data!.id;
      const archived = await api.documents({ documentId }).archive.post({ version: 1 });
      const version = archived.data!.version;
      expect((await api.documents({ documentId }).delete({}, { query: { version } })).status).toBe(
        204,
      );
      expect((await actions(api, workspaceId))?.[0]).toEqual([
        'documents.delete',
        String(documentId),
        owner.userId,
      ]);
    });

    it('leaves a page visit out', async () => {
      const { api, project, workspaceId } = await setup();
      const page = await api.teams({ teamId: project.teamId }).documents.post({ title: 'Plan' });
      const documentId = page.data!.id;
      expect((await api.documents({ documentId }).visit.post()).status).toBe(200);
      expect((await actions(api, workspaceId))?.map(([action]) => action)).toEqual([
        'documents.create',
        'projects.create',
      ]);
    });

    it('records leaving a discussion and leaves marking it read out', async () => {
      const { owner, api, workspaceId } = await setup();
      const board = api.projects({ projectKey: 'MKT' });
      const columnId = (await board.get()).data!.columns[0].id;
      const issueId = (await board.issues.post({ columnId, title: 'Bug' })).data!.id;
      const thread = api.discussions({ kind: 'issue' })({ id: issueId });
      expect((await thread.read.post()).status).toBe(204);
      expect((await thread.following.put({ following: false })).status).toBe(204);
      expect((await actions(api, workspaceId))?.slice(0, 2)).toEqual([
        ['discussions.following', String(issueId), owner.userId],
        ['issues.create', String(issueId), owner.userId],
      ]);
    });

    it('records an edit session of a page once and leaves opening it out', async () => {
      const { owner, api, workspaceId } = await setup();
      const page = await api.projects({ projectKey: 'MKT' }).documents.post({ title: 'Plan' });
      const doc = api.documents({ documentId: page.data!.id });
      const { epoch } = (await doc.session.post()).data!;
      for (const [version, text] of ['A', 'B'].entries()) {
        const saved = await doc.steps.post({
          epoch,
          version,
          clientId: 'owner',
          steps: [
            { stepType: 'replace', from: 1, to: 1, slice: { content: [{ type: 'text', text }] } },
          ],
          content: text,
        });
        expect(saved.status).toBe(200);
        await trackingSettled();
      }
      expect((await actions(api, workspaceId))?.slice(0, 2)).toEqual([
        ['documents.steps', String(page.data!.id), owner.userId],
        ['documents.create', String(page.data!.id), owner.userId],
      ]);
    });

    it("leaves an artifact's state writes out", async () => {
      const { api, workspaceId } = await setup();
      const made = await api
        .projects({ projectKey: 'MKT' })
        .artifacts.post({ title: 'Counter', content: '<p>0</p>' });
      const documentId = made.data!.id;
      expect((await api.documents({ documentId }).state.put({ key: 'n', value: 1 })).status).toBe(
        204,
      );
      expect((await actions(api, workspaceId))?.map(([action]) => action)).toEqual([
        'artifacts.create',
        'projects.create',
      ]);
    });

    it('records the accept of an invite without its secret token', async () => {
      const { api, project, workspaceId } = await setup();
      const invitee = await signUpTestUser({ name: 'Invitee' });
      const invite = await api
        .teams({ teamId: project.teamId })
        .invites.post({ email: invitee.email, role: 'member' });
      const token = invite.data!.token;
      expect((await authedApi(invitee.cookie).invites({ token }).accept.post()).status).toBe(200);
      expect((await actions(api, workspaceId))?.[0]).toEqual([
        'invites.accept',
        null,
        invitee.userId,
      ]);
    });

    it('leaves the reject of an invite out of the workspace it declines', async () => {
      const { api, project, workspaceId } = await setup();
      const invitee = await signUpTestUser({ name: 'Invitee' });
      const invite = await api
        .teams({ teamId: project.teamId })
        .invites.post({ email: invitee.email, role: 'member' });
      const token = invite.data!.token;
      expect((await authedApi(invitee.cookie).invites({ token }).reject.post()).status).toBe(204);
      expect((await actions(api, workspaceId))?.map(([action]) => action)).toEqual([
        'invites.create',
        'projects.create',
      ]);
    });
  });

  it('is listed over MCP with a workspace manager key and refused to others', async () => {
    const { owner, api, workspaceId } = await setup();
    const created = await createAgent(api, 'MKT', {
      name: 'Bot',
      username: 'bot',
      kind: 'external',
    });
    const apiKey = created.data!.apiKey!;
    const columnId = (await api.projects({ projectKey: 'MKT' }).get()).data!.columns[0].id;
    await mcpRpc(apiKey, 'tools/call', {
      name: 'create_issue',
      arguments: { projectKey: 'MKT', columnId, title: 'Fix' },
    });
    await trackingSettled();
    const { key } = await auth.api.createApiKey({ body: { userId: owner.userId, name: 'audit' } });
    const list = (args: Record<string, unknown>, bearer = key) =>
      mcpRpc(bearer, 'tools/call', {
        name: 'list_audit_events',
        arguments: { workspaceId, ...args },
      });

    const all = await list({});
    expect(all.isError).toBe(false);
    const actions = all.structuredContent.data.items.map((e: { action: string }) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['create_issue', 'projects.create']));
    const agents = await list({ agentOnly: 'true' });
    expect(agents.structuredContent.data).toMatchObject({
      total: 1,
      items: [{ action: 'create_issue', actorIsAgent: true, via: 'mcp' }],
    });

    expect((await list({ from: 'yesterday' })).structuredContent).toMatchObject({
      ok: false,
      status: 400,
    });
    // The agent can reach the project but does not manage the workspace.
    expect((await list({}, apiKey)).structuredContent).toMatchObject({ ok: false, status: 404 });
  });

  it('is read by the workspace managers only', async () => {
    const { workspaceId } = await setup();
    const stranger = await signUpTestUser();
    const res = await authedApi(stranger.cookie)
      .workspaces({ workspaceId })
      ['audit-events'].get({ query: {} });
    expect(res.status).toBe(404);
  });
});
