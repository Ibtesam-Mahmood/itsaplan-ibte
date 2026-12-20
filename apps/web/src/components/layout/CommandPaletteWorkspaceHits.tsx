import { useRouter } from 'next/navigation';
import { MessagesSquare, ScrollText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import MarkedText from '@/components/common/MarkedText';
import { CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command';
import { useCurrentWorkspace } from '@/hooks/useCurrentWorkspace';
import { useWorkspaceSlug } from '@/hooks/useWorkspaceSlug';
import type { SearchHitType } from '@/lib/api/endpoints/search';
import { useWorkspaceSearchQuery } from '@/services/search.service';
import { WORKSPACE_PREFIX } from '@/utils/commandFilter';
import { agentBoardPath, issuePath } from '@/utils/paths';

// The workspace search's agent board posts and work logs, each row labelled with its type. The
// groups above already list its issues, pages and initiatives.
// decision: the palette keeps its own issue, page and initiative groups, which search the open
// project first and highlight the matched words; the workspace search adds the types they lack.
// Asked for alone, so the other types' hits do not take the places of these.
const HIT_TYPES: SearchHitType[] = ['board_post', 'log'];

export default function CommandPaletteWorkspaceHits({
  query,
  shown,
  onClose,
}: {
  query: string;
  shown: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('palette');
  const router = useRouter();
  const ws = useWorkspaceSlug();
  const search = useWorkspaceSearchQuery(useCurrentWorkspace()?.id ?? null, query, HIT_TYPES);
  const hits = (search.data ?? []).filter((hit) => hit.projectRef);
  if (!shown || !hits.length) return null;
  const words = query.split(/\s+/);
  return (
    <>
      <CommandSeparator />
      <CommandGroup heading={t('boardAndLogs')}>
        {hits.map((hit, i) => {
          const isLog = hit.type === 'log';
          const Icon = isLog ? ScrollText : MessagesSquare;
          return (
            <CommandItem
              key={`${hit.type}-${hit.id}`}
              value={`${WORKSPACE_PREFIX}${i}`}
              onSelect={() => {
                onClose();
                router.push(
                  isLog
                    ? issuePath(ws, hit.projectRef!, hit.sequenceNumber!)
                    : agentBoardPath(ws, hit.projectRef!),
                );
              }}
            >
              <Icon />
              <span className="min-w-0 flex-1 truncate" dir="auto">
                <MarkedText text={hit.title} words={words} />
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {isLog ? t('typeLog') : t('typeBoardPost')}
              </span>
              {hit.issueKey && (
                <span dir="ltr" className="shrink-0 font-mono text-xs text-muted-foreground">
                  {hit.issueKey}
                </span>
              )}
            </CommandItem>
          );
        })}
      </CommandGroup>
    </>
  );
}
