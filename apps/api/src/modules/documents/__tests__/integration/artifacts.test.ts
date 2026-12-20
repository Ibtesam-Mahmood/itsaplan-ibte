import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { auth } from '@repo/auth';
import { app, authedApi, createProject } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';
import { createRole } from '#tests/helpers/roles';
import { externalAgentKey } from '#tests/helpers/agents';
import { mcpRpc } from '#tests/helpers/mcp';
import { buildMcpServer } from '#mcp/server';
import { ARTIFACT_STATE_MAX_BYTES } from '../../artifacts';

type ApiClient = ReturnType<typeof authedApi>;

const HTML = '<button id="b">0</button><script>artifactState.get("n")</script>';

async function setup() {
  const owner = await signUpTestUser();
  const api = authedApi(owner.cookie);
  await createProject(api, { key: 'MKT', name: 'Marketing' });
  return { owner, api };
}

async function addMember(owner: ApiClient, permissions: unknown): Promise<ApiClient> {
  const role = await createRole(owner, 'MKT', { name: `Role ${Math.random()}`, permissions });
  const user = await signUpTestUser();
  const invite = await owner
    .projects({ projectKey: 'MKT' })
    .invites.post({ email: user.email, role: 'member', roleId: role.data!.id });
  const api = authedApi(user.cookie);
  await api.invites({ token: invite.data!.token }).accept.post();
  return api;
}

async function createArtifact(api: ApiClient) {
  const created = await api
    .projects({ projectKey: 'MKT' })
    .artifacts.post({ title: 'Counter', content: HTML });
  expect(created.status).toBe(201);
  return created.data!;
}

function state(api: ApiClient, documentId: number) {
  return api.documents({ documentId }).state;
}

const clients: Client[] = [];

async function connect(userId: string) {
  const { key } = await auth.api.createApiKey({ body: { userId, name: 'artifacts' } });
  const server = await buildMcpServer(app, { kind: 'api-key', apiKey: key }, userId);
  const client = new Client({ name: 'artifacts-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  clients.push(client);
  return client;
}

async function callTool(client: Client, name: string, args: Record<string, unknown>) {
  const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
  expect(result.isError).toBe(false);
  return (result.structuredContent as { data: Record<string, unknown> }).data;
}

describe('artifacts', () => {
  beforeEach(resetDb);
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
  });

  it('creates an artifact as a page of kind artifact and updates only artifacts', async () => {
    const { api } = await setup();
    const artifact = await createArtifact(api);
    expect(artifact).toMatchObject({ kind: 'artifact', title: 'Counter', content: HTML });

    const page = (await api.projects({ projectKey: 'MKT' }).documents.post({ title: 'Notes' }))
      .data!;
    expect(page.kind).toBe('page');
    const listed = (await api.projects({ projectKey: 'MKT' }).documents.get({ query: {} })).data!;
    expect(listed.map((doc) => [doc.title, doc.kind]).sort()).toEqual([
      ['Counter', 'artifact'],
      ['Notes', 'page'],
    ]);

    const updated = await api
      .documents({ documentId: artifact.id })
      .artifact.patch({ version: artifact.version, content: '<p>v2</p>' });
    expect(updated.status).toBe(200);
    expect(updated.data).toMatchObject({ content: '<p>v2</p>', version: artifact.version + 1 });
    const stale = await api
      .documents({ documentId: artifact.id })
      .artifact.patch({ version: artifact.version, content: '<p>v3</p>' });
    expect(stale.status).toBe(409);

    const onPage = await api
      .documents({ documentId: page.id })
      .artifact.patch({ version: page.version, content: '<p>x</p>' });
    expect(onPage.status).toBe(404);

    const copy = await api
      .documents({ documentId: artifact.id })
      .duplicate.post({ version: updated.data!.version });
    expect(copy.data).toMatchObject({ kind: 'artifact', content: '<p>v2</p>' });
  });

  it('serves the HTML as written, with no block expanded for the viewer', async () => {
    const { api } = await setup();
    const html = '<div data-document-block="issues" data-ref="q1">as written</div>';
    const artifact = (
      await api.projects({ projectKey: 'MKT' }).artifacts.post({ title: 'Blocks', content: html })
    ).data!;
    const read = await api.documents({ documentId: artifact.id }).get();
    expect(read.data?.content).toBe(html);
  });

  it('saves state per artifact, reads it back and removes a key set to null', async () => {
    const { api } = await setup();
    const artifact = await createArtifact(api);

    expect((await state(api, artifact.id).get()).data).toEqual([]);
    expect((await state(api, artifact.id).put({ key: 'count', value: 3 })).status).toBe(204);
    expect(
      (await state(api, artifact.id).put({ key: 'board', value: { cells: ['x', null] } })).status,
    ).toBe(204);
    expect((await state(api, artifact.id).put({ key: 'name', value: 'Ada' })).status).toBe(204);
    expect((await state(api, artifact.id).put({ key: 'count', value: 4 })).status).toBe(204);

    const saved = (await state(api, artifact.id).get()).data!;
    expect(saved.map(({ key, value }) => [key, value])).toEqual([
      ['board', { cells: ['x', null] }],
      ['count', 4],
      ['name', 'Ada'],
    ]);

    expect((await state(api, artifact.id).put({ key: 'name', value: null })).status).toBe(204);
    expect((await state(api, artifact.id).get()).data!.map(({ key }) => key)).toEqual([
      'board',
      'count',
    ]);

    const page = (await api.projects({ projectKey: 'MKT' }).documents.post({ title: 'Notes' }))
      .data!;
    expect((await state(api, page.id).get()).status).toBe(404);
    expect((await state(api, page.id).put({ key: 'x', value: 1 })).status).toBe(404);
  });

  it('caps the state of one artifact', async () => {
    const { api } = await setup();
    const artifact = await createArtifact(api);
    const half = 'x'.repeat(ARTIFACT_STATE_MAX_BYTES / 2);

    expect((await state(api, artifact.id).put({ key: 'a', value: half })).status).toBe(204);
    const over = await state(api, artifact.id).put({ key: 'b', value: half });
    expect(over.status).toBe(413);
    // The refused write is rolled back; replacing a key counts its new size only.
    expect((await state(api, artifact.id).get()).data!.map(({ key }) => key)).toEqual(['a']);
    expect((await state(api, artifact.id).put({ key: 'a', value: half })).status).toBe(204);
    const huge = await state(api, artifact.id).put({
      key: 'c',
      value: 'x'.repeat(ARTIFACT_STATE_MAX_BYTES),
    });
    expect(huge.status).toBe(413);
  });

  it('lets a reader read the state and refuses their writes', async () => {
    const { api } = await setup();
    const artifact = await createArtifact(api);
    await state(api, artifact.id).put({ key: 'count', value: 1 });

    const reader = await addMember(api, { documents: { read: true } });
    expect((await state(reader, artifact.id).get()).data!.map(({ value }) => value)).toEqual([1]);
    expect((await state(reader, artifact.id).put({ key: 'count', value: 2 })).status).toBe(403);

    const editor = await addMember(api, { documents: { read: true, create: true, edit: true } });
    expect((await state(editor, artifact.id).put({ key: 'count', value: 2 })).status).toBe(204);

    const outsider = authedApi((await signUpTestUser()).cookie);
    expect((await state(outsider, artifact.id).get()).status).toBe(403);
  });

  it('creates, updates and reads the state of an artifact over MCP', async () => {
    const { owner, api } = await setup();
    const client = await connect(owner.userId);

    const created = await callTool(client, 'create_artifact', {
      projectKey: 'MKT',
      title: 'Poll',
      content: '<p>Vote</p>',
    });
    expect(created).toMatchObject({ kind: 'artifact', title: 'Poll' });
    const documentId = created.id as number;

    const updated = await callTool(client, 'update_artifact', {
      documentId,
      version: created.version,
      content: '<p>Vote now</p>',
    });
    expect(updated).toMatchObject({ content: '<p>Vote now</p>' });

    await state(api, documentId).put({ key: 'votes', value: { yes: 2 } });
    const read = (await callTool(client, 'get_artifact_state', { documentId })) as unknown;
    expect(read).toMatchObject([{ key: 'votes', value: { yes: 2 } }]);
  });

  it('lets an external agent seed the state over MCP within its role', async () => {
    const { api } = await setup();
    const artifact = await createArtifact(api);
    const documentId = artifact.id;
    const editor = await externalAgentKey(api, 'MKT', 'editor', {
      documents: { read: true, create: true, edit: true },
    });
    const setState = (apiKey: string, args: Record<string, unknown>) =>
      mcpRpc(apiKey, 'tools/call', { name: 'set_artifact_state', arguments: args });

    expect((await setState(editor, { documentId, key: 'n', value: { yes: 2 } })).isError).toBe(
      false,
    );
    expect((await state(api, documentId).get()).data).toMatchObject([
      { key: 'n', value: { yes: 2 } },
    ]);
    expect((await setState(editor, { documentId, key: 'n', value: null })).isError).toBe(false);
    expect((await state(api, documentId).get()).data).toEqual([]);

    const huge = await setState(editor, {
      documentId,
      key: 'n',
      value: 'x'.repeat(ARTIFACT_STATE_MAX_BYTES),
    });
    expect(huge.structuredContent).toMatchObject({ ok: false, status: 413 });

    const reader = await externalAgentKey(api, 'MKT', 'reader', { documents: { read: true } });
    const refused = await setState(reader, { documentId, key: 'n', value: 1 });
    expect(refused.structuredContent).toMatchObject({ ok: false, status: 403 });

    const archived = await api
      .documents({ documentId })
      .archive.post({ version: artifact.version });
    expect(archived.status).toBe(200);
    const onArchived = await setState(editor, { documentId, key: 'n', value: 1 });
    expect(onArchived.structuredContent).toMatchObject({ ok: false, status: 409 });
  });
});
