import { and, ilike, or, sql, type AnyColumn, type SQL, type SQLWrapper } from 'drizzle-orm';
import { likePattern } from './lib';

// The words of a text query, each matched on its own: "transport current" finds
// "Transport - current". Words past MAX_QUERY_WORDS are left out: each one is looked
// up in every text searched.
const MAX_QUERY_WORDS = 10;

export function queryWords(raw: string): string[] {
  return raw.split(/\s+/).slice(0, MAX_QUERY_WORDS);
}

// A word this long also matches a text that holds it with a typo: "deplyo" finds
// "Deploy". A shorter one would match too much: "api" would find "app". Below this
// similarity "runer" would also find "runs" and "run".
const TYPO_MIN_LENGTH = 4;
export const TYPO_SIMILARITY = 0.55;

// text has a word that is word with a typo, through pg_trgm. That word starts with the
// first two letters of word, where a typo is rare, so "ment" does not find "Deployment".
// Undefined when word is too short.
export function typoMatch(word: string, text: SQLWrapper): SQL | undefined {
  const letters = word.replace(/[^\p{L}\p{N}]/gu, '');
  if (word.length < TYPO_MIN_LENGTH || letters.length < 2) return undefined;
  return sql`exists (select 1
    from regexp_split_to_table(lower(${text}), '[[:space:][:punct:]]+') as part(word)
    where starts_with(part.word, lower(${letters.slice(0, 2)}))
      and word_similarity(${word}, part.word) >= ${TYPO_SIMILARITY})`;
}

// Every word of raw in one of texts, a long word also with a typo in title, as a Docs page is
// matched. The typo is looked for only in a title: typoMatch splits the whole text into words.
export function holdsEveryWord(
  raw: string,
  texts: AnyColumn[],
  title?: AnyColumn,
): SQL | undefined {
  return and(
    ...queryWords(raw).map((word) =>
      or(
        ...texts.map((text) => ilike(text, likePattern(word))),
        title ? typoMatch(word, title) : undefined,
      ),
    ),
  );
}

// How well a title matches the whole query, for an ORDER BY: 0 equal to it, 1 starting with it,
// 2 holding it, 3 otherwise. Case and the title's outer spaces are ignored.
export function titleRank(title: SQLWrapper, q: string): SQL {
  const text = sql`lower(trim(${title}))`;
  const word = q.toLowerCase();
  return sql`case when ${text} = ${word} then 0 when starts_with(${text}, ${word}) then 1
    when strpos(${text}, ${word}) > 0 then 2 else 3 end`;
}
