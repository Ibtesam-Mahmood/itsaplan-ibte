'use client';

import WorkspaceAuditLogSection from '@/features/teams/components/workspace/WorkspaceAuditLogSection';
import { useRouteWorkspaceId } from '@/features/teams/hooks/useRouteWorkspaceId';

export default function Page() {
  const workspaceId = useRouteWorkspaceId();
  return workspaceId !== null && <WorkspaceAuditLogSection workspaceId={workspaceId} />;
}
