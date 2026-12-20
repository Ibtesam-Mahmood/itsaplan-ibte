import { Elysia, t } from 'elysia';
import { mcpTool } from '#mcp/generate';
import { requireUser } from '#shared/access';
import { authContext } from '#shared/auth-context';
import { noContent } from '#shared/http';
import { guards } from '#shared/guards';
import { HttpError, rethrowDuplicate } from '#shared/lib';
import { accessErrors, commonErrors, errors } from '#shared/responses';
import { workspaceParams } from '#modules/workspaces/model';
import {
  LabelGroupResponse,
  LabelResponse,
  createLabelBody,
  createLabelGroupBody,
  createWorkspaceLabelBody,
  labelGroupParams,
  labelParams,
  updateLabelBody,
  updateLabelGroupBody,
  updateWorkspaceLabelBody,
  workspaceLabelParams,
} from './model';
import {
  assertInWorkspace,
  createLabel,
  updateLabel,
  deleteLabel,
  createLabelGroup,
  updateLabelGroup,
  deleteLabelGroup,
  createWorkspaceLabel,
  deleteWorkspaceLabel,
  listWorkspaceLabels,
  updateWorkspaceLabel,
} from './service';

export const labelRoutes = new Elysia({ name: 'labels', detail: { tags: ['Labels'] } })
  .use(authContext)
  .use(guards)
  .get(
    '/workspaces/:workspaceId/labels',
    async ({ params, user }) => {
      await assertInWorkspace(params.workspaceId, requireUser(user).id);
      return listWorkspaceLabels(params.workspaceId);
    },
    {
      params: workspaceParams,
      response: { 200: t.Array(LabelResponse), ...accessErrors },
      detail: {
        summary: "List a workspace's labels",
        description:
          'List the labels of the whole workspace. They go on issues, logs and documents in ' +
          'any of its projects and spaces. Get workspaceId from list_teams.',
        ...mcpTool('list_workspace_labels'),
      },
    },
  )

  .post(
    '/workspaces/:workspaceId/labels',
    async ({ standing, body, set }) => {
      try {
        set.status = 201;
        return await createWorkspaceLabel(standing.workspaceId, body);
      } catch (err) {
        rethrowDuplicate(err, 'label');
      }
    },
    {
      workspaceManager: true,
      params: workspaceParams,
      body: createWorkspaceLabelBody,
      response: { 201: LabelResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Create a workspace label',
        description:
          'Create a label for the whole workspace. Only its owner and admins can. It goes on ' +
          'issues, logs and documents in any of its projects and spaces.',
        ...mcpTool('create_workspace_label'),
      },
    },
  )

  .patch(
    '/workspaces/:workspaceId/labels/:labelId',
    async ({ params, standing, body }) => {
      let label;
      try {
        label = await updateWorkspaceLabel(params.labelId, standing.workspaceId, body);
      } catch (err) {
        rethrowDuplicate(err, 'label');
      }
      if (!label) throw new HttpError(404, 'Label not found');
      return label;
    },
    {
      workspaceManager: true,
      params: workspaceLabelParams,
      body: updateWorkspaceLabelBody,
      response: { 200: LabelResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Update a workspace label',
        description: "Update a workspace label's name or color.",
        ...mcpTool('update_workspace_label'),
      },
    },
  )

  .delete(
    '/workspaces/:workspaceId/labels/:labelId',
    async ({ params, standing }) => {
      await deleteWorkspaceLabel(params.labelId, standing.workspaceId);
      return noContent();
    },
    {
      workspaceManager: true,
      params: workspaceLabelParams,
      response: { 204: t.Void(), ...commonErrors },
      detail: {
        summary: 'Delete a workspace label',
        description: 'Delete a workspace label. It comes off every item that has it.',
        ...mcpTool('delete_workspace_label'),
      },
    },
  )

  .post(
    '/projects/:projectKey/labels',
    async ({ project, body, set }) => {
      try {
        set.status = 201;
        return await createLabel({ projectId: project.id, ...body });
      } catch (err) {
        rethrowDuplicate(err, 'label');
      }
    },
    {
      body: createLabelBody,
      permission: ['labels', 'create'],
      response: { 201: LabelResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Create a label',
        description: 'Create a label. groupId puts it in a label group.',
        ...mcpTool('create_label'),
      },
    },
  )

  .patch(
    '/projects/:projectKey/labels/:labelId',
    async ({ params, project, body }) => {
      let label;
      try {
        label = await updateLabel(params.labelId, project.id, body);
      } catch (err) {
        rethrowDuplicate(err, 'label');
      }
      if (!label) throw new HttpError(404, 'Label not found');
      return label;
    },
    {
      body: updateLabelBody,
      params: labelParams,
      permission: ['labels', 'edit'],
      response: { 200: LabelResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Update a label',
        description:
          "Update a label's name, color or group. groupId null removes it from its group.",
        ...mcpTool('update_label'),
      },
    },
  )

  .delete(
    '/projects/:projectKey/labels/:labelId',
    async ({ params, project }) => {
      await deleteLabel(params.labelId, project.id);
      return noContent();
    },
    {
      params: labelParams,
      permission: ['labels', 'delete'],
      response: { 204: t.Void(), ...commonErrors },
      detail: {
        summary: 'Delete a label',
        description: 'Delete a label.',
        ...mcpTool('delete_label'),
      },
    },
  )

  .post(
    '/projects/:projectKey/label-groups',
    async ({ project, body, set }) => {
      try {
        set.status = 201;
        return await createLabelGroup({ projectId: project.id, ...body });
      } catch (err) {
        rethrowDuplicate(err, 'label group');
      }
    },
    {
      body: createLabelGroupBody,
      permission: ['labels', 'create'],
      response: { 201: LabelGroupResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Create a label group',
        description: 'Create a label group, a named set of labels.',
        ...mcpTool('create_label_group'),
      },
    },
  )

  .patch(
    '/projects/:projectKey/label-groups/:groupId',
    async ({ params, project, body }) => {
      let group;
      try {
        group = await updateLabelGroup(params.groupId, project.id, body);
      } catch (err) {
        rethrowDuplicate(err, 'label group');
      }
      if (!group) throw new HttpError(404, 'Label group not found');
      return group;
    },
    {
      body: updateLabelGroupBody,
      params: labelGroupParams,
      permission: ['labels', 'edit'],
      response: { 200: LabelGroupResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Update a label group',
        description: "Update a label group's name or color.",
        ...mcpTool('update_label_group'),
      },
    },
  )

  .delete(
    '/projects/:projectKey/label-groups/:groupId',
    async ({ params, project }) => {
      await deleteLabelGroup(params.groupId, project.id);
      return noContent();
    },
    {
      params: labelGroupParams,
      permission: ['labels', 'delete'],
      response: { 204: t.Void(), ...commonErrors },
      detail: {
        summary: 'Delete a label group',
        description: 'Delete a label group.',
        ...mcpTool('delete_label_group'),
      },
    },
  );
