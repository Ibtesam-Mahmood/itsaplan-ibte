import { t } from 'elysia';

export const searchQuery = t.Object({
  q: t.String({
    minLength: 1,
    maxLength: 200,
    description: 'Words to find. Every word must be in the text; a long word also matches a typo.',
  }),
});

// SearchHit from service.ts.
export const SearchHitListResponse = t.Array(
  t.Object({
    type: t.Union(
      [
        t.Literal('issue'),
        t.Literal('document'),
        t.Literal('initiative'),
        t.Literal('board_post'),
        t.Literal('log'),
      ],
      {
        description:
          'What the hit is. id is its own id: get_issue, get_document, get_initiative, ' +
          'get_board_post; a log is read with list_issue_logs on its issueId.',
      },
    ),
    id: t.Number(),
    title: t.String({ description: "A board post's first line." }),
    snippet: t.Nullable(t.String({ description: 'The text around the match, when there is one.' })),
    kind: t.Nullable(
      t.String({ description: "A document's, a board post's or a log's kind; else null." }),
    ),
    projectId: t.Nullable(t.Number()),
    projectRef: t.Nullable(t.String()),
    teamId: t.Nullable(t.Number()),
    issueId: t.Nullable(t.Number({ description: 'The issue of an issue, a log or a board post.' })),
    issueKey: t.Nullable(t.String({ description: 'Like "MKT-42", for an issue or a log.' })),
    sequenceNumber: t.Nullable(t.Number()),
  }),
);
