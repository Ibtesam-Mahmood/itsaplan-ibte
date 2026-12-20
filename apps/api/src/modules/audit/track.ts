import { and, eq, gt, sql } from 'drizzle-orm';
import { aiAgent, auditEvent, db, project, team } from '@repo/db';
import { PG_INT_MAX } from '#shared/lib';
import { getMcpClientRequest, getMcpToolName } from '#shared/mcp-request';
import {
  requestAddressOf,
  requestProjectOf,
  requestWorkspaceOf,
  type TrackedAnswer,
  type TrackedRequest,
} from '#shared/request-tracker';

const VERBS: Record<string, string> = {
  POST: 'create',
  PUT: 'update',
  PATCH: 'update',
  DELETE: 'delete',
};

// Writes no one reads in the log: POST /mcp itself (its tool calls are recorded one by one),
// sign-in, a page visit or edit session opened, a discussion marked read, an artifact's state
// writes, and a runner's claims, heartbeats and progress reports. An artifact script can write
// its state many times a second.
const UNTRACKED =
  /^\/(mcp|api\/auth\/\*|documents\/:documentId\/(visit|state|session)|discussions\/:kind\/:id\/read|agent-(runs|chats)\/(claim|:\w+\/(heartbeat|events|trace)))$/;

// An editor saves a page every second or two while typing, so each person's edits of a page
// are one row per window.
const EDIT_STEPS = '/documents/:documentId/steps';
const EDIT_WINDOW = sql`now() - interval '10 minutes'`;

const clientIpHeader = process.env.CLIENT_IP_HEADER;

// The request tracker of the api (shared/request-tracker.ts): every successful write of a
// person or an agent becomes one audit_event in the workspace it changed. A write that names
// no workspace, such as the caller's own account settings, is not recorded.
export async function trackAudit({ request, route, params, body }: TrackedRequest) {
  if (!VERBS[request.method] || UNTRACKED.test(route)) return undefined;
  // Read before the handler runs, so a request that deletes the team still finds it.
  const fromParams = await paramWorkspace(params);
  return async ({ status, user, value }: TrackedAnswer) => {
    if (status < 200 || status >= 300 || !user) return;
    const [agent] = await db
      .select({ teamId: aiAgent.teamId })
      .from(aiAgent)
      .where(eq(aiAgent.userId, user.id))
      .limit(1);
    const workspaceId =
      fromParams ??
      (await guardedWorkspace(request.headers)) ??
      (await notedWorkspace(request.headers)) ??
      positiveInt(field(value, 'workspaceId')) ??
      (agent ? await teamWorkspace(agent.teamId) : null);
    if (workspaceId == null) return;
    const target = targetOf(
      request.method,
      route,
      params,
      status,
      createdReply(route, value, user.id) ?? value,
    );
    if (route === EDIT_STEPS && (await editedRecently(workspaceId, user.id, target.id))) return;
    const tool = getMcpToolName(request);
    const client = getMcpClientRequest(request);
    await db.insert(auditEvent).values({
      workspaceId,
      actorUserId: user.id,
      actorIsAgent: agent != null,
      action: tool ?? target.action,
      targetType: target.type,
      targetId: target.id,
      via: client ? 'mcp' : isKeyRequest(request) ? 'api' : 'web',
      ip: clientIp(client ?? request),
      diff: fieldNames(body),
    });
  };
}

// What a write changed, read from its route: the row it created when it answers 201 on a
// collection (`POST /projects/:projectKey/issues`), otherwise the object its last path
// parameter names. A segment after that parameter is the action (`/issues/:issueId/archive`).
// An invite's `:token` is its secret, so it is never stored as the target.
export function targetOf(
  method: string,
  route: string,
  params: Record<string, unknown>,
  status: number,
  value: unknown,
): { type: string | null; id: string | null; action: string } {
  const parts = route.split('/').filter(Boolean);
  const last = parts.at(-1) ?? '';
  const created = status === 201 ? field(value, 'id') : undefined;
  if (created != null && !last.startsWith(':')) {
    return { type: last, id: String(created), action: `${last}.create` };
  }
  const at = parts.map((part) => part.startsWith(':')).lastIndexOf(true);
  if (at < 0) return { type: last || null, id: null, action: `${last}.${VERBS[method]}` };
  const name = parts[at].slice(1);
  // The type is the nearest segment before it that is no parameter: `/discussions/:kind/:id`.
  const type =
    parts
      .slice(0, at)
      .reverse()
      .find((part) => !part.startsWith(':')) ?? name;
  const rest = parts.slice(at + 1);
  return {
    type,
    id: name === 'token' ? null : String(params[name]),
    action: `${type}.${rest.length > 0 ? rest.join('.') : VERBS[method]}`,
  };
}

// A post on the agent board answers with its whole thread. The reply it made is the caller's
// newest post among the thread's replies; a new thread has none of them.
function createdReply(route: string, value: unknown, userId: string): unknown {
  if (route !== '/projects/:projectKey/board-posts') return undefined;
  const replies = field(value, 'replies');
  if (!Array.isArray(replies)) return undefined;
  return replies.filter((post: unknown) => field(post, 'authorUserId') === userId).at(-1);
}

async function paramWorkspace(params: Record<string, unknown>): Promise<number | null> {
  const workspaceId = positiveInt(params.workspaceId);
  if (workspaceId != null) return workspaceId;
  const teamId = positiveInt(params.teamId);
  return teamId != null ? teamWorkspace(teamId) : null;
}

// The workspace of the project an access guard resolved.
async function guardedWorkspace(headers: Headers): Promise<number | null> {
  const noted = requestProjectOf(headers);
  if (!noted) return null;
  if (noted.teamId != null) return teamWorkspace(noted.teamId);
  const [row] = await db
    .select({ workspaceId: team.workspaceId })
    .from(project)
    .innerJoin(team, eq(team.id, project.teamId))
    .where(eq(project.id, noted.projectId));
  return row?.workspaceId ?? null;
}

// The workspace a guard noted for an object it resolved outside any project.
async function notedWorkspace(headers: Headers): Promise<number | null> {
  const noted = requestWorkspaceOf(headers);
  if (!noted) return null;
  return 'workspaceId' in noted ? noted.workspaceId : teamWorkspace(noted.teamId);
}

async function editedRecently(
  workspaceId: number,
  userId: string,
  documentId: string | null,
): Promise<boolean> {
  const [row] = await db
    .select({ id: auditEvent.id })
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.workspaceId, workspaceId),
        gt(auditEvent.createdAt, EDIT_WINDOW),
        eq(auditEvent.actorUserId, userId),
        eq(auditEvent.action, 'documents.steps'),
        eq(auditEvent.targetId, documentId ?? ''),
      ),
    )
    .limit(1);
  return row != null;
}

async function teamWorkspace(teamId: number): Promise<number | null> {
  const [row] = await db
    .select({ workspaceId: team.workspaceId })
    .from(team)
    .where(eq(team.id, teamId));
  return row?.workspaceId ?? null;
}

function field(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined;
}

function positiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= PG_INT_MAX ? n : null;
}

function isKeyRequest(request: Request): boolean {
  return request.headers.has('x-api-key') || request.headers.has('authorization');
}

// A header is stored only when the operator names it: a client that reaches the api without a
// proxy that overwrites X-Forwarded-For writes any address there.
function clientIp(request: Request): string | null {
  if (clientIpHeader) return request.headers.get(clientIpHeader);
  return requestAddressOf(request);
}

// The names of the fields a request sent, never their values, which can hold secrets.
function fieldNames(body: unknown): { fields: string[] } | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const fields = Object.keys(body);
  return fields.length > 0 ? { fields } : null;
}
