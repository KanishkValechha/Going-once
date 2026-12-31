/** Shares a list out over as few rows as it needs, with about as many in each. */
export function inRows<T>(list: T[], most: number): T[][] {
  const count = Math.ceil(list.length / most);
  const start = (row: number) => Math.round((row * list.length) / count);
  return Array.from({ length: count }, (_, row) => list.slice(start(row), start(row + 1)));
}
