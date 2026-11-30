import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const books = sqliteTable("travel_books", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  version: integer("version").notNull(),
  body: text("body").notNull(),
  lastOp: text("last_op").notNull(),
  inviteHash: text("invite_hash"),
}, table => [index("travel_owner").on(table.owner), index("travel_invite").on(table.inviteHash)]);

export const editors = sqliteTable("travel_editors", {
  bookId: text("book_id").notNull().references(() => books.id),
  userId: text("user_id").notNull(),
}, table => [
  primaryKey({ columns: [table.bookId, table.userId] }),
  index("travel_editor").on(table.userId),
]);
