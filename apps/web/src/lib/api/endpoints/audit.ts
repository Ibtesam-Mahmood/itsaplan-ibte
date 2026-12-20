import { request } from '@/lib/api/core/client';
import { pageQuery, type Page, type PageParams } from '@/lib/api/core/paging';

export interface AuditActor {
  id: string;
  name: string;
  image: string | null;
}

// One change made through the api. `action` is the MCP tool name for a tool call,
// otherwise `<target type>.<verb>`. `diff.fields` names the fields the request sent.
export interface AuditEvent {
  id: number;
  actor: AuditActor | null;
  actorIsAgent: boolean;
  action: string;
  targetType: string | null;
  targetId: string | null;
  via: 'web' | 'api' | 'mcp';
  ip: string | null;
  diff: { fields?: string[] } | null;
  createdAt: string;
}

export interface AuditFilters {
  actorUserId?: string;
  agentOnly?: boolean;
  target?: string;
  // ISO timestamps: from is inclusive, to is exclusive.
  from?: string;
  to?: string;
}

export const listAuditEvents = (workspaceId: number, params: PageParams, filters: AuditFilters) =>
  request<Page<AuditEvent>>(
    `/workspaces/${workspaceId}/audit-events${pageQuery(params, {
      ...filters,
      agentOnly: filters.agentOnly ? 'true' : undefined,
    })}`,
  );

export const listAuditActorOptions = (workspaceId: number) =>
  request<AuditActor[]>(`/workspaces/${workspaceId}/audit-events/actors/options`);
