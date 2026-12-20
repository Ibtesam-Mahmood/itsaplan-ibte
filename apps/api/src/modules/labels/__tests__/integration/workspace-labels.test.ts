import { describe, it, expect, beforeEach } from 'bun:test';
import { authedApi, createProject, ownWorkspaceId, type Api } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { addProjectMember } from '#tests/helpers/members';
import { resetDb } from '#tests/helpers/db';

// Workspace labels (/workspaces/:workspaceId/labels) are labels with no project. One goes on
// the issues, logs and documents anywhere in its workspace, and each of their lists filters by it.

async function setup() {
  const owner = await signUpTestUser();
  const asOwner = authedApi(owner.cookie);
  await createProject(asOwner, { key: 'MKT', name: 'Marketing' });
  const workspaceId = await ownWorkspaceId(asOwner);
  const view = (await asOwner.projects({ projectKey: 'MKT' }).get()).data!;
  const columnId = view.columns[0].id;
  const newIssue = async (title: string) =>
    (await asOwner.projects({ projectKey: 'MKT' }).issues.post({ columnId, title })).data!;
  const tag = (
    await asOwner.workspaces({ workspaceId }).labels.post({ name: 'security', color: '#ff0000' })
  ).data!;
  return { asOwner, workspaceId, projectId: view.project.id, newIssue, tag };
}

async function projectLabels(client: Api, projectKey = 'MKT') {
  return (await client.projects({ projectKey }).get()).data!.labels;
}

describe('workspace labels', () => {
  beforeEach(resetDb);

  it('puts one workspace label on an issue, a doc, an artifact and a log, and each list filters by it', async () => {
    const { asOwner, workspaceId, projectId, newIssue, tag } = await setup();
    expect(tag).toMatchObject({ projectId: null, workspaceId, name: 'security' });
    // The issue label picker reads the project's labels, the workspace's included.
    expect((await projectLabels(asOwner)).map((l) => l.id)).toContain(tag.id);

    const tagged = await newIssue('Tagged');
    await newIssue('Plain');
    const patched = await asOwner.issues({ issueId: tagged.id }).patch({ labelIds: [tag.id] });
    expect(patched.status).toBe(200);
    const issues = await asOwner
      .projects({ projectKey: 'MKT' })
      .issues.get({ query: { labelIds: String(tag.id) } });
    expect(issues.data!.map((i) => i.id)).toEqual([tagged.id]);

    const docs = asOwner.projects({ projectKey: 'MKT' });
    const page = (await docs.documents.post({ title: 'Threat model' })).data!;
    await docs.documents.post({ title: 'Other' });
    const artifact = (await docs.artifacts.post({ title: 'Audit', content: '<p>x</p>' })).data!;
    const labeled = await asOwner.documents({ documentId: page.id }).labels.put({
      labelIds: [tag.id],
    });
    expect(labeled.data).toMatchObject({ id: page.id, labelIds: [tag.id] });
    await asOwner.documents({ documentId: artifact.id }).labels.put({ labelIds: [tag.id] });
    expect((await asOwner.documents({ documentId: page.id }).get()).data!.labelIds).toEqual([
      tag.id,
    ]);
    const found = await docs.documents.get({ query: { labelId: tag.id } });
    expect(found.data!.map((d) => d.id).sort()).toEqual([page.id, artifact.id].sort());
    expect(found.data!.map((d) => d.labelIds)).toEqual([[tag.id], [tag.id]]);

    const workspaceDoc = (
      await asOwner.workspaces({ workspaceId }).documents.post({ title: 'Policy' })
    ).data!;
    await asOwner.documents({ documentId: workspaceDoc.id }).labels.put({ labelIds: [tag.id] });
    const searched = await asOwner
      .workspaces({ workspaceId })
      .documents.search.get({ query: { labelId: tag.id, projects: String(projectId) } });
    expect(searched.data!.map((d) => d.id).sort()).toEqual(
      [page.id, artifact.id, workspaceDoc.id].sort(),
    );

    const logs = asOwner.issues({ issueId: tagged.id }).logs;
    const log = (await logs.post({ kind: 'review', title: 'Audit', body: 'ok' })).data!;
    await logs.post({ kind: 'dev', title: 'Other', body: 'ok' });
    const setLog = await asOwner['issue-logs']({ logId: log.id }).labels.put({
      labelIds: [tag.id],
    });
    expect(setLog.data).toMatchObject({ id: log.id, labelIds: [tag.id] });
    const logList = await logs.get({ query: { labelId: tag.id } });
    expect(logList.data!.map((l) => l.id)).toEqual([log.id]);

    // Deleting the label takes it off everything.
    expect(
      (await asOwner.workspaces({ workspaceId }).labels({ labelId: tag.id }).delete()).status,
    ).toBe(204);
    expect((await docs.documents.get({ query: { labelId: tag.id } })).data).toEqual([]);
    expect((await logs.get({ query: { labelId: tag.id } })).data).toEqual([]);
  });

  it('lets anyone in the workspace list its labels and only its owner and admins change them', async () => {
    const { asOwner, workspaceId, tag } = await setup();
    const asMember = await addProjectMember(asOwner, 'MKT');
    const listed = await asMember.workspaces({ workspaceId }).labels.get();
    expect(listed.data!.map((l) => l.id)).toEqual([tag.id]);
    expect((await asMember.workspaces({ workspaceId }).labels.post({ name: 'x' })).status).toBe(
      404,
    );
    expect(
      (await asMember.workspaces({ workspaceId }).labels({ labelId: tag.id }).patch({ name: 'y' }))
        .status,
    ).toBe(404);
    // A project route reaches no workspace label.
    expect(
      (
        await asOwner
          .projects({ projectKey: 'MKT' })
          .labels({ labelId: tag.id })
          .patch({ name: 'y' })
      ).status,
    ).toBe(404);

    const outsider = authedApi((await signUpTestUser()).cookie);
    expect((await outsider.workspaces({ workspaceId }).labels.get()).status).toBe(404);

    const renamed = await asOwner
      .workspaces({ workspaceId })
      .labels({ labelId: tag.id })
      .patch({ name: 'sec' });
    expect(renamed.data).toMatchObject({ id: tag.id, name: 'sec' });
  });

  it('keeps names unique per scope', async () => {
    const { asOwner, workspaceId } = await setup();
    const dup = await asOwner.workspaces({ workspaceId }).labels.post({ name: 'security' });
    expect(dup.status).toBe(409);
    // A project label may share a workspace label's name.
    const own = await asOwner.projects({ projectKey: 'MKT' }).labels.post({ name: 'security' });
    expect(own.status).toBe(201);
  });

  it("refuses a label from outside the item's workspace or project", async () => {
    const { asOwner, workspaceId, newIssue } = await setup();
    const other = authedApi((await signUpTestUser()).cookie);
    const foreign = (
      await other
        .workspaces({ workspaceId: await ownWorkspaceId(other) })
        .labels.post({ name: 'z' })
    ).data!;
    const issue = await newIssue('Task');
    expect(
      (await asOwner.issues({ issueId: issue.id }).patch({ labelIds: [foreign.id] })).status,
    ).toBe(400);
    const log = (
      await asOwner.issues({ issueId: issue.id }).logs.post({ kind: 'dev', title: 't', body: 'b' })
    ).data!;
    expect(
      (await asOwner['issue-logs']({ logId: log.id }).labels.put({ labelIds: [foreign.id] }))
        .status,
    ).toBe(400);

    // A project label goes on that project's pages, not on the workspace's.
    const projectLabel = (await asOwner.projects({ projectKey: 'MKT' }).labels.post({ name: 'p' }))
      .data!;
    const workspaceDoc = (
      await asOwner.workspaces({ workspaceId }).documents.post({ title: 'Policy' })
    ).data!;
    expect(
      (
        await asOwner
          .documents({ documentId: workspaceDoc.id })
          .labels.put({ labelIds: [projectLabel.id] })
      ).status,
    ).toBe(400);
  });

  it('keeps a workspace label on an issue moved to another project of the workspace', async () => {
    const { asOwner, newIssue, tag } = await setup();
    const ops = (await createProject(asOwner, { key: 'OPS', name: 'Ops' })).data!;
    const issue = await newIssue('Task');
    await asOwner.issues({ issueId: issue.id }).patch({ labelIds: [tag.id] });
    const own = (await asOwner.projects({ projectKey: 'MKT' }).labels.post({ name: 'mkt' })).data!;
    const logs = asOwner.issues({ issueId: issue.id }).logs;
    const log = (await logs.post({ kind: 'dev', title: 't', body: 'b' })).data!;
    await asOwner['issue-logs']({ logId: log.id }).labels.put({ labelIds: [tag.id, own.id] });
    const moved = await asOwner.issues({ issueId: issue.id }).move.post({ projectId: ops.id });
    expect(moved.status).toBe(200);
    expect(moved.data!.labelIds).toEqual([tag.id]);
    // The log drops the old project's label.
    expect((await logs.get({ query: {} })).data!.map((l) => l.labelIds)).toEqual([[tag.id]]);
  });

  it("drops the old project's labels from a page moved to the workspace's Docs", async () => {
    const { asOwner, tag } = await setup();
    const own = (await asOwner.projects({ projectKey: 'MKT' }).labels.post({ name: 'mkt' })).data!;
    const page = (await asOwner.projects({ projectKey: 'MKT' }).documents.post({ title: 'P' }))
      .data!;
    const document = asOwner.documents({ documentId: page.id });
    await document.labels.put({ labelIds: [tag.id, own.id] });
    const moved = await document.move.post({ version: page.version, parentId: null });
    expect(moved.status).toBe(200);
    expect((await document.get()).data!.labelIds).toEqual([tag.id]);
  });

  it('keeps the labels of an archived page and labels a locked one', async () => {
    const { asOwner, tag } = await setup();
    const page = (await asOwner.projects({ projectKey: 'MKT' }).documents.post({ title: 'P' }))
      .data!;
    const document = asOwner.documents({ documentId: page.id });
    const locked = await document.lock.post({ version: page.version });
    expect(locked.status).toBe(200);
    expect((await document.labels.put({ labelIds: [tag.id] })).status).toBe(200);
    const unlocked = await document.unlock.post({ version: locked.data!.version });
    await document.archive.post({ version: unlocked.data!.version });
    expect((await document.labels.put({ labelIds: [] })).status).toBe(409);
    expect((await document.get()).data!.labelIds).toEqual([tag.id]);
  });

  it('keeps the workspace labels of an issue template in a copied project', async () => {
    const { asOwner, tag } = await setup();
    await asOwner
      .projects({ projectKey: 'MKT' })
      ['issue-templates'].post({ name: 'Bug', labelIds: [tag.id] });
    const copied = await asOwner.projects({ projectKey: 'MKT' }).copy.post({
      key: 'DST',
      name: 'Destination',
    });
    expect(copied.status).toBe(201);
    const templates = await asOwner.projects({ projectKey: 'DST' })['issue-templates'].get();
    expect(templates.data!.map((tpl) => tpl.labelIds)).toEqual([[tag.id]]);
  });

  it('keeps the labels of a duplicated page and of a page in a copied project', async () => {
    const { asOwner, tag } = await setup();
    const source = asOwner.projects({ projectKey: 'MKT' });
    const own = (await source.labels.post({ name: 'mkt' })).data!;
    const page = (await source.documents.post({ title: 'Report' })).data!;
    const document = asOwner.documents({ documentId: page.id });
    await document.labels.put({ labelIds: [tag.id, own.id] });
    const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

    const duplicate = await document.duplicate.post({ version: page.version });
    expect(sorted(duplicate.data!.labelIds)).toEqual(sorted([tag.id, own.id]));

    const copied = await source.copy.post({
      key: 'DST',
      name: 'Destination',
      include: { documents: true, labels: true },
    });
    expect(copied.status).toBe(201);
    const copiedOwn = (await projectLabels(asOwner, 'DST')).find((l) => l.name === 'mkt')!;
    const pages = (await asOwner.projects({ projectKey: 'DST' }).documents.get({ query: {} }))
      .data!;
    expect(pages.map((d) => sorted(d.labelIds))).toEqual([
      sorted([tag.id, copiedOwn.id]),
      sorted([tag.id, copiedOwn.id]),
    ]);
  });
});
