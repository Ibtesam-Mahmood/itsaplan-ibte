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

type ApiClient = ReturnType<typeof authedApi>;

const REPORT = [
  { key: 'summary', label: 'Summary', type: 'text' as const },
  { key: 'score', label: 'Score', type: 'number' as const },
  { key: 'due', label: 'Due', type: 'date' as const },
  { key: 'status', label: 'Status', type: 'select' as const, options: ['draft', 'final'] },
  { key: 'reviewer', label: 'Reviewer', type: 'user' as const },
  { key: 'issue', label: 'Issue', type: 'issue' as const },
];

async function setup() {
  const owner = await signUpTestUser();
  const api = authedApi(owner.cookie);
  await createProject(api, { key: 'MKT', name: 'Marketing' });
  const project = (await api.projects({ projectKey: 'MKT' }).get()).data!;
  return { owner, api, project };
}

async function addMember(owner: ApiClient, permissions: unknown) {
  const role = await createRole(owner, 'MKT', { name: `Role ${Math.random()}`, permissions });
  const user = await signUpTestUser();
  const invite = await owner
    .projects({ projectKey: 'MKT' })
    .invites.post({ email: user.email, role: 'member', roleId: role.data!.id });
  const api = authedApi(user.cookie);
  await api.invites({ token: invite.data!.token }).accept.post();
  return { user, api };
}

function defineReport(api: ApiClient) {
  return api
    .projects({ projectKey: 'MKT' })
    ['document-properties']({ kind: 'report' })
    .put({ properties: REPORT });
}

const clients: Client[] = [];

async function connect(userId: string) {
  const { key } = await auth.api.createApiKey({ body: { userId, name: 'properties' } });
  const server = await buildMcpServer(app, { kind: 'api-key', apiKey: key }, userId);
  const client = new Client({ name: 'properties-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  clients.push(client);
  return client;
}

async function callTool(client: Client, name: string, args: Record<string, unknown>) {
  const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
  expect(result.isError).toBe(false);
  return (result.structuredContent as { data: unknown }).data;
}

describe('document kinds and properties', () => {
  beforeEach(resetDb);
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
  });

  it('checks each property type on write', async () => {
    const { owner, api, project } = await setup();
    expect((await defineReport(api)).data!.map((property) => property.key)).toEqual(
      REPORT.map((property) => property.key),
    );
    const issue = (
      await api
        .projects({ projectKey: 'MKT' })
        .issues.post({ columnId: project.columns[0]!.id, title: 'Ship release' })
    ).data!;
    const docs = api.projects({ projectKey: 'MKT' }).documents;
    const valid = {
      summary: 'All good',
      score: 4.5,
      due: '2026-02-28',
      status: 'final',
      reviewer: owner.userId,
      issue: issue.id,
    };
    const created = await docs.post({ title: 'Q1', kind: 'report', properties: valid });
    expect(created.status).toBe(201);
    // Treaty revives the date string.
    expect(created.data!.metadata).toEqual({
      properties: { ...valid, due: new Date(valid.due) },
    });

    const outsider = await signUpTestUser();
    const rejected: Record<string, unknown>[] = [
      { summary: 5 },
      { score: '5' },
      { due: '2026-02-30' },
      { status: 'lost' },
      { reviewer: outsider.userId },
      { issue: issue.id + 1000 },
      { unknown: 'x' },
    ];
    for (const properties of rejected) {
      const response = await docs.post({ title: 'Bad', kind: 'report', properties });
      expect([JSON.stringify(properties), response.status]).toEqual([
        JSON.stringify(properties),
        400,
      ]);
    }
    // A page of another kind has none of the report's properties.
    expect((await docs.post({ title: 'Note', properties: { summary: 'x' } })).status).toBe(400);

    const updated = await api
      .documents({ documentId: created.data!.id })
      .patch({ version: created.data!.version, properties: { status: 'draft', score: null } });
    expect(updated.status).toBe(200);
    expect(updated.data!.metadata).toEqual({ properties: { status: 'draft', score: null } });
    const refused = await api
      .documents({ documentId: created.data!.id })
      .patch({ version: updated.data!.version, properties: { status: 'lost' } });
    expect(refused.status).toBe(400);

    // A stored value whose option was removed does not refuse an edit of another property.
    await api
      .projects({ projectKey: 'MKT' })
      ['document-properties']({ kind: 'report' })
      .put({
        properties: REPORT.map((p) => (p.key === 'status' ? { ...p, options: ['final'] } : p)),
      });
    const stale = await api.documents({ documentId: created.data!.id }).patch({
      version: updated.data!.version,
      properties: { status: 'draft', score: null, summary: 'Edited' },
    });
    expect(stale.status).toBe(200);
  });

  it('lets project admins define the properties and members read them', async () => {
    const { api } = await setup();
    const settings = api.projects({ projectKey: 'MKT' })['document-properties'];
    expect(
      (
        await settings({ kind: 'report' }).put({
          properties: [{ key: 'status', label: 'Status', type: 'select' }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await settings({ kind: 'report' }).put({
          properties: [REPORT[0]!, REPORT[0]!],
        })
      ).status,
    ).toBe(400);
    await defineReport(api);
    await settings({ kind: 'kb' }).put({ properties: [REPORT[0]!] });

    const reader = await addMember(api, { documents: { read: true } });
    const listed = (await reader.api.projects({ projectKey: 'MKT' })['document-properties'].get())
      .data!;
    expect(listed.map((property) => [property.kind, property.key])).toEqual([
      ['kb', 'summary'],
      ...REPORT.map((property) => ['report', property.key]),
    ]);
    expect(
      (
        await reader.api
          .projects({ projectKey: 'MKT' })
          ['document-properties']({ kind: 'report' })
          .put({ properties: [] })
      ).status,
    ).toBe(403);

    expect((await settings({ kind: 'report' }).put({ properties: [] })).data).toEqual([]);
  });

  it('copies the properties with the pages of a project copy', async () => {
    const { api } = await setup();
    await defineReport(api);
    const copied = await api
      .projects({ projectKey: 'MKT' })
      .copy.post({ key: 'CPY', name: 'Copy', include: { documents: true } });
    expect(copied.status).toBe(201);
    const list = async (projectKey: string) =>
      (await api.projects({ projectKey })['document-properties'].get()).data!.map(
        ({ id: _id, ...property }) => property,
      );
    const source = await list('MKT');
    expect(source).toHaveLength(REPORT.length);
    expect(await list('CPY')).toEqual(source);
  });

  it('creates a personal page private to its creator', async () => {
    const { owner, api } = await setup();
    const docs = api.projects({ projectKey: 'MKT' }).documents;
    const personal = (await docs.post({ title: 'My plan', kind: 'personal', isPrivate: false }))
      .data!;
    expect(personal).toMatchObject({
      kind: 'personal',
      isPrivate: true,
      visibility: 'private',
      ownerUserId: owner.userId,
    });

    const member = await addMember(api, { documents: { read: true, create: true, edit: true } });
    const seen = (await member.api.projects({ projectKey: 'MKT' }).documents.get({ query: {} }))
      .data!;
    expect(seen.map((document) => document.id)).not.toContain(personal.id);
  });

  it('lets an agent create a report with properties over MCP and filters by kind', async () => {
    const { owner, api } = await setup();
    await defineReport(api);
    await api.projects({ projectKey: 'MKT' }).documents.post({ title: 'Glossary', kind: 'kb' });
    const client = await connect(owner.userId);

    const schema = (await callTool(client, 'list_document_properties', {
      projectKey: 'MKT',
    })) as { key: string }[];
    expect(schema.map((property) => property.key)).toContain('status');

    const report = (await callTool(client, 'create_document', {
      projectKey: 'MKT',
      title: 'Run 42',
      kind: 'report',
      properties: { status: 'final', score: 3 },
    })) as { id: number };
    expect(report).toMatchObject({
      kind: 'report',
      metadata: { properties: { status: 'final', score: 3 } },
    });

    const refused = CallToolResultSchema.parse(
      await client.callTool({
        name: 'create_document',
        arguments: { projectKey: 'MKT', title: 'Bad', kind: 'report', properties: { score: 'x' } },
      }),
    );
    expect(refused.isError).toBe(true);

    const reports = (await callTool(client, 'list_documents', {
      projectKey: 'MKT',
      kind: 'report',
    })) as { id: number }[];
    expect(reports.map((document) => document.id)).toEqual([report.id]);
    const kb = (await callTool(client, 'list_documents', {
      projectKey: 'MKT',
      kind: 'kb',
    })) as { title: string }[];
    expect(kb.map((document) => document.title)).toEqual(['Glossary']);
  });

  it('lets an external agent define a kind over MCP, then fill it in', async () => {
    const { api } = await setup();
    const documents = { read: true, create: true, edit: true };
    const admin = await externalAgentKey(api, 'MKT', 'admin', {
      documents,
      custom_fields: { read: true, create: true, edit: true },
    });
    const call = (apiKey: string, name: string, args: Record<string, unknown>) =>
      mcpRpc(apiKey, 'tools/call', { name, arguments: { projectKey: 'MKT', ...args } });

    const defined = await call(admin, 'set_document_properties', {
      kind: 'report',
      properties: [REPORT[1], REPORT[3]],
    });
    expect(defined.isError).toBe(false);
    expect(defined.structuredContent.data.map((p: { key: string }) => p.key)).toEqual([
      'score',
      'status',
    ]);

    const report = await call(admin, 'create_document', {
      title: 'Run 7',
      kind: 'report',
      properties: { score: 9, status: 'draft' },
    });
    const documentId = report.structuredContent.data.id as number;
    expect((await api.documents({ documentId }).get()).data).toMatchObject({
      kind: 'report',
      metadata: { properties: { score: 9, status: 'draft' } },
    });

    const invalid = await call(admin, 'set_document_properties', {
      kind: 'report',
      properties: [{ key: 'status', label: 'Status', type: 'select' }],
    });
    expect(invalid.structuredContent).toMatchObject({ ok: false, status: 400 });

    const writer = await externalAgentKey(api, 'MKT', 'writer', { documents });
    const refused = await call(writer, 'set_document_properties', {
      kind: 'report',
      properties: [],
    });
    expect(refused.structuredContent).toMatchObject({ ok: false, status: 403 });
    const kept = (await api.projects({ projectKey: 'MKT' })['document-properties'].get()).data!;
    expect(kept.map((property) => property.key)).toEqual(['score', 'status']);
  });
});
