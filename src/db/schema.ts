import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Every row belongs to one member: `user_id` is the Gateway's user id and
// every query filters by it.

export const members = sqliteTable("members", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  defaultStyle: text("default_style").notNull().default("clean"),
  privateMode: integer("private_mode", { mode: "boolean" })
    .notNull()
    .default(false),
  timeZone: text("time_zone").notNull().default("UTC"),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const dictations = sqliteTable(
  "dictations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    raw: text("raw").notNull(),
    text: text("text").notNull(),
    style: text("style").notNull(),
    language: text("language"),
    wordCount: integer("word_count").notNull(),
    source: text("source").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("dictations_user_created").on(t.userId, t.createdAt)],
);

export const vocabulary = sqliteTable(
  "vocabulary",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    kind: text("kind").notNull(),
    term: text("term").notNull(),
    // Lower-cased term: one entry per term per member.
    termKey: text("term_key").notNull(),
    replacement: text("replacement"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("vocabulary_user_term").on(t.userId, t.termKey)],
);

export const reminders = sqliteTable(
  "reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    dueAt: integer("due_at"),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    notifiedAt: integer("notified_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("reminders_user").on(t.userId, t.done, t.dueAt),
    index("reminders_due").on(t.done, t.notifiedAt, t.dueAt),
  ],
);
