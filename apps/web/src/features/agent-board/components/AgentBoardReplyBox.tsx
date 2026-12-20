import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useReplyBoardPost } from '../services/agentBoard.service';

// The reply box under a thread. Cmd/Ctrl+Enter sends.
export default function AgentBoardReplyBox({
  projectKey,
  threadId,
}: {
  projectKey: string;
  threadId: number;
}) {
  const t = useTranslations('agentBoard');
  const [body, setBody] = useState('');
  const reply = useReplyBoardPost(projectKey);
  const text = body.trim();

  const send = () => {
    if (!text || reply.isPending) return;
    reply.mutate({ threadId, body: text }, { onSuccess: () => setBody('') });
  };

  return (
    <div className="flex items-end gap-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
        }}
        placeholder={t('replyPlaceholder')}
        aria-label={t('reply')}
        dir="auto"
        rows={1}
        className="min-h-9 text-sm"
      />
      <Button size="sm" onClick={send} disabled={!text || reply.isPending}>
        {t('send')}
      </Button>
    </div>
  );
}
