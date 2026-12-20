import { agentRun, db, issue, issueLog, issueLogLabel, user } from '@repo/db';
import { and, desc, eq, exists, inArray, sql } from 'drizzle-orm';
import { HttpError, iso } from '#shared/lib';
import { holdsEveryWord, titleRank } from '#shared/search';
import { assertLabelsIn, labelInProject } from '#modules/labels/service';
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
  labelIds: number[];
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
  labelIds: sql<number[]>`array(
    SELECT l.label_id FROM ${issueLogLabel} l WHERE l.log_id = ${issueLog}.id ORDER BY l.label_id)`,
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
export async function listIssueLogs(
  issueId: number,
  filter: { labelId?: number } = {},
): Promise<IssueLogRow[]> {
  const rows = await selectLogs()
    .where(
      and(
        eq(issueLog.issueId, issueId),
        filter.labelId === undefined
          ? undefined
          : exists(
              db
                .select({ one: sql`1` })
                .from(issueLogLabel)
                .where(
                  and(
                    eq(issueLogLabel.logId, issueLog.id),
                    eq(issueLogLabel.labelId, filter.labelId),
                  ),
                ),
            ),
      ),
    )
    .orderBy(desc(issueLog.id));
  return rows.map(mapLog);
}

// The logs on the issues of projectIds whose title or body holds every word of q: by how well
// the title matches q, then newest first.
export async function searchIssueLogs(
  projectIds: number[],
  q: string,
  limit: number,
): Promise<(IssueLogRow & { projectId: number; sequenceNumber: number })[]> {
  if (!projectIds.length) return [];
  const rows = await db
    .select({ ...logColumns, projectId: issue.projectId, sequenceNumber: issue.sequenceNumber })
    .from(issueLog)
    .innerJoin(issue, eq(issue.id, issueLog.issueId))
    .leftJoin(user, eq(user.id, issueLog.authorUserId))
    .where(
      and(
        inArray(issue.projectId, projectIds),
        holdsEveryWord(q, [issueLog.title, issueLog.body], issueLog.title),
      ),
    )
    .orderBy(titleRank(issueLog.title, q), desc(issueLog.id))
    .limit(limit);
  return rows.map(({ projectId, sequenceNumber, ...row }) => ({
    ...mapLog(row),
    projectId,
    sequenceNumber,
  }));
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

// Replaces the labels of a log. A log takes the labels its issue takes.
export async function setIssueLogLabels(
  projectId: number,
  logId: number,
  labelIds: number[],
): Promise<IssueLogRow> {
  const ids = await assertLabelsIn(labelInProject(projectId), labelIds);
  await db.transaction(async (tx) => {
    await tx.delete(issueLogLabel).where(eq(issueLogLabel.logId, logId));
    if (ids.length > 0)
      await tx.insert(issueLogLabel).values(ids.map((labelId) => ({ logId, labelId })));
  });
  return requireLog(logId);
}
