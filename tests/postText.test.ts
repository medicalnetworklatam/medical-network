/* Tests for the text rules shared by Comunidad, the state chats and the
   comments under Novedades posts (src/lib/postText.ts).

   Run with:  npm test
   It ends with "ALL POST TEXT TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import { commentsCount, countChars, dbTrim, MAX_CHARS } from '../src/lib/postText.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

// Trimming exactly like the database: spaces, tabs, carriage returns and
// line breaks at both ends; nothing else
same('trim: spaces and line breaks at both ends', dbTrim(' \t Hola\r\n '), 'Hola')
same('trim: inside stays', dbTrim('  Hola\n\nmundo  '), 'Hola\n\nmundo')
same('trim: only blanks become empty', dbTrim(' \n\t\r '), '')
same('trim: a no-break space is kept (the database keeps it)', dbTrim(' Hola'), ' Hola')

// Counting like the database
same('count: letters', countChars('Hola'), 4)
same('count: an accent is one', countChars('vídeo'), 5)
same('count: an emoji is one', countChars('😀'), 1)
same('limit: 2000', MAX_CHARS, 2000)

// "N comentarios" in the Novedades preview
same('no comments: nothing shown', commentsCount(0), '')
same('one comment', commentsCount(1), '1 comentario')
same('two comments', commentsCount(2), '2 comentarios')
same('many comments', commentsCount(37), '37 comentarios')
same('a strange count: nothing shown', commentsCount(Number.NaN), '')
same('a negative count: nothing shown', commentsCount(-1), '')

if (failures.length) {
  console.error(failures.length + ' POST TEXT TEST(S) FAILED:\n\n' + failures.join('\n\n'))
  process.exit(1)
}
console.log(`ALL POST TEXT TESTS PASSED (${passed} checks)`)
