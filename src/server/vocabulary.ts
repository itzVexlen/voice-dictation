import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { vocabulary } from "@/db/schema";
import { AppError, notFound } from "./errors";

const MAX_ENTRIES = 500;

export const createEntryInput = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("word"), term: z.string().trim().min(1).max(100) }).strict(),
    z
      .object({
        kind: z.literal("replacement"),
        term: z.string().trim().min(1).max(100),
        replacement: z.string().trim().min(1).max(2000),
      })
      .strict(),
  ]);

export const updateEntryInput = z
  .object({
    id: z.string().min(1),
    term: z.string().trim().min(1).max(100).optional(),
    replacement: z.string().trim().min(1).max(2000).optional(),
  })
  .strict();

export interface Entry {
  id: string;
  kind: "word" | "replacement";
  term: string;
  replacement: string | null;
}

const shown = {
  id: vocabulary.id,
  kind: vocabulary.kind,
  term: vocabulary.term,
  replacement: vocabulary.replacement,
};

const duplicate = () =>
  new AppError(409, "duplicate", "You already have an entry for that word or phrase.");

export async function listEntries(userId: string): Promise<Entry[]> {
  return (await db
    .select(shown)
    .from(vocabulary)
    .where(eq(vocabulary.userId, userId))
    .orderBy(asc(vocabulary.termKey))) as Entry[];
}

async function taken(userId: string, termKey: string, except?: string) {
  const [row] = await db
    .select({ id: vocabulary.id })
    .from(vocabulary)
    .where(and(eq(vocabulary.userId, userId), eq(vocabulary.termKey, termKey)));
  return row !== undefined && row.id !== except;
}

function isUniqueViolation(error: unknown) {
  return String((error as Error)?.message ?? error).includes("UNIQUE") ||
    String((error as { cause?: Error })?.cause?.message ?? "").includes("UNIQUE");
}

export async function createEntry(
  userId: string,
  input: z.infer<typeof createEntryInput>,
): Promise<Entry> {
  const termKey = input.term.toLowerCase();
  if (await taken(userId, termKey)) throw duplicate();
  const [{ n }] = (await db
    .select({ n: count() })
    .from(vocabulary)
    .where(eq(vocabulary.userId, userId))) as [{ n: number }];
  if (n >= MAX_ENTRIES)
    throw new AppError(422, "limit", `You can keep up to ${MAX_ENTRIES} entries. Delete one to add another.`);
  try {
    const [row] = await db
      .insert(vocabulary)
      .values({
        id: crypto.randomUUID(),
        userId,
        kind: input.kind,
        term: input.term,
        termKey,
        replacement: input.kind === "replacement" ? input.replacement : null,
        createdAt: Date.now(),
      })
      .returning(shown);
    return row as Entry;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate();
    throw error;
  }
}

export async function updateEntry(
  userId: string,
  { id, term, replacement }: z.infer<typeof updateEntryInput>,
): Promise<Entry> {
  const [current] = await db
    .select(shown)
    .from(vocabulary)
    .where(and(eq(vocabulary.id, id), eq(vocabulary.userId, userId)));
  if (!current) throw notFound("entry");
  const change: Partial<typeof vocabulary.$inferInsert> = {};
  if (term !== undefined) {
    if (await taken(userId, term.toLowerCase(), id)) throw duplicate();
    change.term = term;
    change.termKey = term.toLowerCase();
  }
  if (replacement !== undefined && current.kind === "replacement") change.replacement = replacement;
  if (Object.keys(change).length === 0) return current as Entry;
  try {
    const [row] = await db
      .update(vocabulary)
      .set(change)
      .where(and(eq(vocabulary.id, id), eq(vocabulary.userId, userId)))
      .returning(shown);
    return row as Entry;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate();
    throw error;
  }
}

export async function deleteEntry(userId: string, id: string): Promise<void> {
  const rows = await db
    .delete(vocabulary)
    .where(and(eq(vocabulary.id, id), eq(vocabulary.userId, userId)))
    .returning({ id: vocabulary.id });
  if (rows.length === 0) throw notFound("entry");
}
