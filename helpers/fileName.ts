/**
 * A name as part of a file name that every phone and computer accepts. Keeps the letters of every language, and the two
 * invisible joiners some Indian names need. Cut short, because most devices allow 255 bytes and a letter takes up to
 * four, and never between a letter and its marks. No dots, because Windows refuses names like `CON.Cup`. Empty when
 * nothing is left, such as for a name of only emoji.
 */
export const safeFileName = (name: string) =>
  name
    .replace(/[^\p{L}\p{M}\p{N}\u200c\u200d_-]+/gu, '-')
    .replace(/^(.{0,60})(?!\p{M}).*$/u, '$1')
    .replace(/^[^\p{L}\p{N}]+|-+$/gu, '');
