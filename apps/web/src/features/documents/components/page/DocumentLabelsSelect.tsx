'use client';

import type { ProjectDocument } from '@/lib/api/endpoints/documents';
import LabelsSelect from '@/components/common/fields/LabelsSelect';
import { useSetDocumentLabels, useWorkspaceLabelsQuery } from '../../services/documents.service';

// The page's labels. decision: the picker offers the workspace's labels; the API also takes a
// project page's own project labels, which only MCP and the API set for now.
export default function DocumentLabelsSelect({
  spaceKey,
  document,
  editable,
}: {
  spaceKey: string;
  document: ProjectDocument;
  editable: boolean;
}) {
  const labels = useWorkspaceLabelsQuery(document.workspaceId).data ?? [];
  const setLabels = useSetDocumentLabels(spaceKey);
  if (labels.length === 0 || (!editable && document.labelIds.length === 0)) return null;

  const toggle = (id: number) => {
    const labelIds = document.labelIds.includes(id)
      ? document.labelIds.filter((one) => one !== id)
      : [...document.labelIds, id];
    setLabels.mutate({ documentId: document.id, labelIds });
  };

  return (
    <LabelsSelect
      labels={labels}
      groups={[]}
      value={document.labelIds}
      onToggle={toggle}
      readOnly={!editable}
    />
  );
}
