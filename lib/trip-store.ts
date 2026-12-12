import type {TripItem} from "./ledger";

export async function listTrips(db: D1Database, user: string): Promise<TripItem[]> {
  const list = await db.prepare(`
    SELECT b.id, b.version, (b.owner = ?) AS is_owner,
      json_extract(b.body, '$.title') AS title,
      json_extract(b.body, '$.start') AS start,
      json_extract(b.body, '$.end') AS end,
      json_array_length(b.body, '$.entries') AS count
    FROM travel_books b
    WHERE b.owner = ? OR EXISTS (
      SELECT 1 FROM travel_editors e WHERE e.book_id = b.id AND e.user_id = ?
    )
    ORDER BY b.rowid DESC
  `).bind(user, user, user).all<Omit<TripItem, "owner"> & {is_owner: number}>();
  return list.results.map(({is_owner, ...item}) => ({...item, owner: is_owner === 1}));
}

export async function deleteTrip(db: D1Database, id: string, user: string, version: number) {
  // D1 batches are atomic. Use the same ownership and revision check for
  // both writes so a stale confirmation never revokes an editor's access.
  const [, removed] = await db.batch([
    db.prepare(`DELETE FROM travel_editors WHERE book_id = ? AND EXISTS (
      SELECT 1 FROM travel_books WHERE id = ? AND owner = ? AND version = ?
    )`).bind(id, id, user, version),
    db.prepare("DELETE FROM travel_books WHERE id = ? AND owner = ? AND version = ?")
      .bind(id, user, version),
  ]);
  return removed.meta.changes === 1;
}
