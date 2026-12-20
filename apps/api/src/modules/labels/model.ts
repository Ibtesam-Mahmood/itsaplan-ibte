import { t } from 'elysia';

export const labelParams = t.Object({ projectKey: t.String(), labelId: t.Numeric() });
export const labelGroupParams = t.Object({ projectKey: t.String(), groupId: t.Numeric() });
export const workspaceLabelParams = t.Object({ workspaceId: t.Numeric(), labelId: t.Numeric() });

// A label DTO (LabelRow from the service). A workspace label has projectId null.
export const LabelResponse = t.Object({
  id: t.Number(),
  projectId: t.Nullable(t.Number()),
  workspaceId: t.Nullable(t.Number()),
  groupId: t.Nullable(t.Number()),
  name: t.String(),
  color: t.String(),
});

// A label group DTO (LabelGroupRow from the service).
export const LabelGroupResponse = t.Object({
  id: t.Number(),
  projectId: t.Number(),
  name: t.String(),
  color: t.String(),
});

export const createLabelBody = t.Object({
  name: t.String({ minLength: 1 }),
  color: t.Optional(t.String()),
  groupId: t.Optional(t.Nullable(t.Integer())),
});

export const updateLabelBody = t.Partial(createLabelBody);

export const createLabelGroupBody = t.Object({
  name: t.String({ minLength: 1 }),
  color: t.Optional(t.String()),
});

export const updateLabelGroupBody = t.Partial(createLabelGroupBody);

// A workspace label has no group.
export const createWorkspaceLabelBody = createLabelGroupBody;

export const updateWorkspaceLabelBody = updateLabelGroupBody;

// The labels to put on an item, replacing those it has.
export const setLabelsBody = t.Object({
  labelIds: t.Array(t.Integer(), {
    description: 'Label ids from get_project or list_workspace_labels. [] removes them all.',
  }),
});
