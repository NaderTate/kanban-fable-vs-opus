export function sortByPos<T extends { position: string }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
  );
}
