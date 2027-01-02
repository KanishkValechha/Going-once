/**
 * A name as part of a file name that every phone and computer accepts. Keeps the letters of every language, and the two
 * invisible joiners some Indian names need. No dots, because Windows refuses names like `CON.Cup`. Empty when nothing is
 * left, such as for a name of only emoji.
 */
export function safeFileName(name: string) {
  // Marks and joiners count only after a letter, because emoji use them too.
  const words = name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200c\u200d_]*/gu) ?? [];
  // Most devices allow 255 bytes, and an Indian letter takes three. Cut only between letters, never between one and its marks.
  let short = '';
  for (const { segment } of new Intl.Segmenter().segment(words.join('-'))) {
    if (short.length + segment.length > 70) break;
    short += segment;
  }
  return short.replace(/-+$/, '');
}
