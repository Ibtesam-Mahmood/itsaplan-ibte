import { agentRun, db, issue, issueLog, user } from '@repo/db';
import { and, desc, eq } from 'drizzle-orm';
import { HttpError, iso } from '#shared/lib';
import { notifyIssueLog } from '#modules/notifications/service';
import { recordActivity } from './activity';

// Typed write-ups of work on an issue (dev, review, other), mostly by agents. Each new
// log is one entry on the issue's timeline and a notification to its watchers.

export type IssueLogKind = 'dev' | 'review' | 'other';

export interface IssueLogRow {
  id: number;
  issueId: number;
  authorUserId: string | null;
  authorName: string | null;
  authorImage: string | null;
  kind: IssueLogKind;
  title: string;
  body: string;
  agentRunId: number | null;
  createdAt: string;
}

export interface IssueLogInput {
  kind: IssueLogKind;
  title: string;
  body: string;
  agentRunId?: number | null;
}

const logColumns = {
  id: issueLog.id,
  issueId: issueLog.issueId,
  authorUserId: issueLog.authorUserId,
  authorName: user.name,
  authorImage: user.image,
  kind: issueLog.kind,
  title: issueLog.title,
  body: issueLog.body,
  agentRunId: issueLog.agentRunId,
  createdAt: issueLog.createdAt,
};

function selectLogs() {
  return db.select(logColumns).from(issueLog).leftJoin(user, eq(user.id, issueLog.authorUserId));
}

function mapLog(
  row: Omit<IssueLogRow, 'createdAt' | 'kind'> & { kind: string; createdAt: Date },
): IssueLogRow {
  return { ...row, kind: row.kind as IssueLogKind, createdAt: iso(row.createdAt) };
}

// ponytail: whole list, newest first; page it when an issue holds hundreds of logs.
export async function listIssueLogs(issueId: number): Promise<IssueLogRow[]> {
  const rows = await selectLogs().where(eq(issueLog.issueId, issueId)).orderBy(desc(issueLog.id));
  return rows.map(mapLog);
}

// The log a route guard resolves: its project and its author. Null when there is none.
export async function getIssueLogRef(
  logId: number,
): Promise<{ projectId: number; authorUserId: string | null } | null> {
  const rows = await db
    .select({ projectId: issue.projectId, authorUserId: issueLog.authorUserId })
    .from(issueLog)
    .innerJoin(issue, eq(issue.id, issueLog.issueId))
    .where(eq(issueLog.id, logId));
  return rows[0] ?? null;
}

async function requireLog(logId: number): Promise<IssueLogRow> {
  const rows = await selectLogs().where(eq(issueLog.id, logId));
  if (!rows[0]) throw new HttpError(404, 'Log not found');
  return mapLog(rows[0]);
}

export async function createIssueLog(
  projectId: number,
  issueId: number,
  authorUserId: string,
  input: IssueLogInput,
): Promise<IssueLogRow> {
  // A run of another project would link the log to work it cannot have been part of.
  if (input.agentRunId != null) {
    const [run] = await db
      .select({ id: agentRun.id })
      .from(agentRun)
      .where(and(eq(agentRun.id, input.agentRunId), eq(agentRun.projectId, projectId)));
    if (!run) throw new HttpError(400, 'Agent run not found in this project');
  }
  const [row] = await db
    .insert(issueLog)
    .values({ issueId, authorUserId, ...input })
    .returning({ id: issueLog.id });

  const [activity] = await recordActivity(
    issueId,
    [{ action: 'log', subject: { value: input.kind }, to: { value: input.title, id: row.id } }],
    authorUserId,
  );
  await notifyIssueLog(projectId, { issueId, activityId: activity.id, authorUserId });
  return requireLog(row.id);
}

// The timeline keeps the title the log was written with.
export async function updateIssueLog(
  logId: number,
  patch: Partial<Omit<IssueLogInput, 'agentRunId'>>,
): Promise<IssueLogRow> {
  if (Object.keys(patch).length > 0)
    await db.update(issueLog).set(patch).where(eq(issueLog.id, logId));
  return requireLog(logId);
}

export async function deleteIssueLog(logId: number): Promise<boolean> {
  const removed = await db
    .delete(issueLog)
    .where(eq(issueLog.id, logId))
    .returning({ id: issueLog.id });
  return removed.length > 0;
}
