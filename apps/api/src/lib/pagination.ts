export const PAGE_SIZE = 50;

/**
 * Query for one page after the row `cursor` names, plus one extra row that tells us whether more exist.
 * No `skip`: once the cursor row stops matching the filter (a case that was closed), skip would drop a real row.
 * shortcut: if the cursor row has been deleted the page comes back empty, switch to value-based cursors if that bites.
 */
export const pageArgs = (cursor?: string) => ({ take: PAGE_SIZE + (cursor ? 2 : 1), ...(cursor ? { cursor: { id: cursor } } : {}) });

export function toPage<T>(rows: T[], cursorOf: (row: T) => string, cursor?: string) {
  const after = rows.filter((row) => cursorOf(row) !== cursor);
  const data = after.slice(0, PAGE_SIZE);
  return { data, meta: { nextCursor: after.length > PAGE_SIZE ? cursorOf(data[data.length - 1]!) : null } };
}
