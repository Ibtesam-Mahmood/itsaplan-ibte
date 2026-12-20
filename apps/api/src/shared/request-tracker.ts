import { Elysia, ElysiaCustomStatusResponse } from 'elysia';
import type { SessionUser } from './auth-context';
import { errorAnswer } from './lib';

// A request handed to an extension of the api before its handler runs, after it is
// validated and before the session and the access guards are resolved.
export interface TrackedRequest {
  request: Request;
  // The matched route as declared, with its parameters unfilled: `/teams/:teamId`.
  route: string;
  params: Record<string, unknown>;
  // The parsed body of a route that reads one; undefined where the handler reads the raw
  // request.
  body: unknown;
}

// The answer of a tracked request: what its handler returned, or the status of the error
// that refused or failed it.
export interface TrackedAnswer {
  status: number;
  // The account the session or credential belongs to, null on a route that reads none or
  // where the request failed before it was read.
  user: SessionUser | null;
  // The handler's value; undefined when it returned a raw Response or failed.
  value: unknown;
}

type FinishTracking = (answer: TrackedAnswer) => Promise<void>;

// Called for every request. It returns undefined for a request it does not follow, or
// the call that takes the request's answer, so it can read what the request is about to
// change while it is still there.
type RequestTracker = (request: TrackedRequest) => Promise<FinishTracking | undefined> | undefined;

const trackers = new Set<RequestTracker>();

// Every tracker added runs for every request. The call it returns removes the tracker.
export function addRequestTracker(next: RequestTracker): () => void {
  trackers.add(next);
  return () => trackers.delete(next);
}

let removeSet: (() => void) | undefined;

// The single-tracker contract extensions are built against: it replaces the tracker it set
// before, and a call without one only removes it. Trackers added with addRequestTracker stay.
export function setRequestTracker(next?: RequestTracker): void {
  removeSet?.();
  removeSet = next ? addRequestTracker(next) : undefined;
}

const pending = new WeakMap<Request, FinishTracking[]>();
const addresses = new WeakMap<Request, string>();

// The address of the connection the request came in on. Behind a proxy it is the proxy's.
// A request the app handles in process, such as a tool call over MCP, has none.
export function requestAddressOf(request: Request): string | null {
  return addresses.get(request) ?? null;
}

const projects = new WeakMap<Headers, { projectId: number; teamId?: number }>();

// Notes the project an access guard resolved for the request, and its team where the guard
// read the project row: a request that deletes the project still names its team.
export function noteRequestProject(headers: Headers, projectId: number, teamId?: number): void {
  projects.set(headers, { projectId, teamId });
}

export function requestProjectOf(headers: Headers): { projectId: number; teamId?: number } | null {
  return projects.get(headers) ?? null;
}

type NotedPlace = { workspaceId: number } | { teamId: number };

const places = new WeakMap<Headers, NotedPlace>();

// Notes the workspace, or the team, of an object a guard resolved by its id outside any
// project: an initiative, a team or workspace page, an invite.
export function noteRequestWorkspace(headers: Headers, place: NotedPlace): void {
  places.set(headers, place);
}

export function requestWorkspaceOf(headers: Headers): NotedPlace | null {
  return places.get(headers) ?? null;
}

// Elysia reads a request's body only for the routes whose handler or hooks name `body`,
// and a hook on every route that named it would read the body of each one, which leaves
// nothing for a route that reads the raw request: better-auth, the git webhooks. Read by
// a computed key, the body is what the route parsed for itself, or undefined.
const BODY = ['bo', 'dy'].join('');

function answerOf(value: unknown, status: unknown): Omit<TrackedAnswer, 'user'> {
  if (value instanceof Response) return { status: value.status, value: undefined };
  if (value instanceof ElysiaCustomStatusResponse) {
    return { status: Number(value.code), value: value.response };
  }
  return { status: typeof status === 'number' ? status : 200, value };
}

const finishing = new Set<Promise<void>>();

// Resolves once every answer handed over so far is done with. Tests wait on it.
export async function trackingSettled(): Promise<void> {
  await Promise.all(finishing);
}

// Not awaited: the response does not wait for the tracker's own queries and writes.
function finishTracking(
  request: Request,
  user: SessionUser | null | undefined,
  answer: Omit<TrackedAnswer, 'user'>,
): void {
  const finishes = pending.get(request);
  if (!finishes) return;
  pending.delete(request);
  for (const finish of finishes) {
    const done = finish({ ...answer, user: user ?? null })
      .catch((error: unknown) => console.error('[request-tracker] with the answer:', error))
      .finally(() => finishing.delete(done));
    finishing.add(done);
  }
}

// The answer is handed over before it is sent. An error is handed over before the planner's
// onError turns it into the response, since this is registered first, and is left to it.
export const requestTracking = new Elysia({ name: 'request-tracking' })
  .onBeforeHandle({ as: 'global' }, async (ctx) => {
    if (trackers.size === 0) return;
    const { request, route } = ctx;
    const address = ctx.server?.requestIP(request)?.address;
    if (address) addresses.set(request, address);
    const body = (ctx as Record<string, unknown>)[BODY];
    const finishes: FinishTracking[] = [];
    for (const tracker of trackers) {
      try {
        const finish = await tracker({ request, route, params: ctx.params ?? {}, body });
        if (finish) finishes.push(finish);
      } catch (error) {
        console.error('[request-tracker] before the handler:', error);
      }
    }
    if (finishes.length > 0) pending.set(request, finishes);
  })
  .onAfterHandle({ as: 'global' }, (ctx) =>
    finishTracking(
      ctx.request,
      (ctx as { user?: SessionUser | null }).user,
      answerOf(ctx.responseValue, ctx.set.status),
    ),
  )
  .onError({ as: 'global' }, (ctx) =>
    finishTracking(ctx.request, (ctx as { user?: SessionUser | null }).user, {
      status: errorAnswer(ctx.code, ctx.error).status,
      value: undefined,
    }),
  );
