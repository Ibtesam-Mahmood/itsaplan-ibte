import { useDocumentNavigation } from '@/hooks/useDocumentNavigation';
import { DOCUMENT_KINDS, type DocumentKind } from '@/lib/api/endpoints/documents';
import {
  DOCUMENT_CREATED_RANGES,
  DOCUMENT_SORTS,
  type DocumentCreatedRange,
  type DocumentSort,
} from '../utils/documentList';

const defaults: {
  sort: DocumentSort;
  direction: 'asc' | 'desc';
  creator: string | null;
  range: DocumentCreatedRange;
  kind: DocumentKind | null;
  // The value each select property of the chosen kind must hold.
  properties: Record<string, string>;
  label: number | null;
  scroll: number;
} = {
  sort: 'position',
  direction: 'asc',
  creator: null,
  range: 'all',
  kind: null,
  properties: {},
  label: null,
  scroll: 0,
};

// The rail's sort, filters and scroll, kept for the session so they survive a reload.
export function useDocumentsRailView(spaceKey: string) {
  const [view, setView] = useDocumentNavigation(spaceKey, 'index', defaults);
  const sort = DOCUMENT_SORTS.includes(view.sort) ? view.sort : 'position';
  const range = DOCUMENT_CREATED_RANGES.includes(view.range) ? view.range : 'all';
  const kind = view.kind && DOCUMENT_KINDS.includes(view.kind) ? view.kind : null;
  const properties = kind ? (view.properties ?? {}) : {};
  const labelId = view.label ?? null;
  return {
    sort,
    direction: view.direction === 'desc' ? ('desc' as const) : ('asc' as const),
    creatorId: view.creator,
    range,
    kind,
    properties,
    labelId,
    filterCount:
      Number(view.creator !== null) +
      Number(range !== 'all') +
      Number(kind !== null) +
      Object.keys(properties).length +
      Number(labelId !== null),
    scroll: view.scroll,
    setView,
    clearFilters: () =>
      setView((previous) => ({
        ...previous,
        creator: null,
        range: 'all',
        kind: null,
        properties: {},
        label: null,
      })),
  };
}
