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

let tracker: RequestTracker | undefined;

export function setRequestTracker(next?: RequestTracker): void {
  tracker = next;
}

const pending = new WeakMap<Request, FinishTracking>();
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
  const finish = pending.get(request);
  if (!finish) return;
  pending.delete(request);
  const done = finish({ ...answer, user: user ?? null })
    .catch((error: unknown) => console.error('[request-tracker] with the answer:', error))
    .finally(() => finishing.delete(done));
  finishing.add(done);
}

// The answer is handed over before it is sent. An error is handed over before the planner's
// onError turns it into the response, since this is registered first, and is left to it.
export const requestTracking = new Elysia({ name: 'request-tracking' })
  .onBeforeHandle({ as: 'global' }, async (ctx) => {
    if (!tracker) return;
    try {
      const { request, route } = ctx;
      const body = (ctx as Record<string, unknown>)[BODY];
      const finish = await tracker({ request, route, params: ctx.params ?? {}, body });
      if (finish) pending.set(request, finish);
    } catch (error) {
      console.error('[request-tracker] before the handler:', error);
    }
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
