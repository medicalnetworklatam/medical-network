/* Text rules shared by the community board, the state chats
   (PostBoard.tsx) and the comments under a Novedades post
   (NewsComments.tsx, migration 9). All three are stored the same way:
   plain text, 1 to 2,000 characters after the database trims spaces and
   line breaks at both ends.

   Tested by tests/postText.test.ts. */

/** The database allows 1 to 2,000 characters */
export const MAX_CHARS = 2000

/** Removes spaces, tabs, carriage returns and line breaks at both ends,
    exactly like the database does (btrim(body, E' \t\r\n')). Not .trim(),
    which also removes other kinds of spaces the database keeps. */
export function dbTrim(text: string): string {
  return text.replace(/^[ \t\r\n]+/, '').replace(/[ \t\r\n]+$/, '')
}

/** Counts characters like the database (char_length): an emoji counts as 1 */
export function countChars(text: string): number {
  return Array.from(text).length
}

/* "15 nov 2026, 14:05", in the reader's own time zone */
const DATE_TIME = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso)).replace('.', '')
}

/** A Novedades post's comments in the list's preview: "1 comentario",
    "3 comentarios"; '' when there are none (nothing is shown) */
export function commentsCount(count: number): string {
  if (!(count > 0)) return ''
  return count === 1 ? '1 comentario' : count + ' comentarios'
}
