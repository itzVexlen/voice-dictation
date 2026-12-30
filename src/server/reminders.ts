import { and, asc, count, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members, reminders } from "@/db/schema";
import { extractReminder } from "./ai";
import { notFound } from "./errors";
import { ensureMember, rememberTimeZone } from "./members";
import { isTimeZone, localDateTime, tomorrowMorning } from "./text";

export interface Reminder {
  id: string;
  title: string;
  notes: string;
  dueAt: number | null;
  done: boolean;
  notifiedAt: number | null;
  createdAt: number;
}

const shown = {
  id: reminders.id,
  title: reminders.title,
  notes: reminders.notes,
  dueAt: reminders.dueAt,
  done: reminders.done,
  notifiedAt: reminders.notifiedAt,
  createdAt: reminders.createdAt,
};

export const TABS = ["upcoming", "due", "done"] as const;
export type Tab = (typeof TABS)[number];

const title = z.string().trim().min(1, "Give the reminder a title.").max(200);
const notes = z.string().trim().max(2000);
const dueAt = z.number().int().positive().nullable();

export const extractInput = z
  .object({ text: z.string().trim().min(1, "Say or type a reminder first.").max(2000), timeZone: z.string().optional() })
  .strict();

export async function extract(
  user: { id: string; email: string },
  { text, timeZone }: z.infer<typeof extractInput>,
) {
  const member = await ensureMember(user);
  const zone = isTimeZone(timeZone) ? timeZone : member.timeZone;
  if (zone !== member.timeZone) await rememberTimeZone(user.id, zone);
  return extractReminder(text, zone, localDateTime(Date.now(), zone));
}

export const createInput = z.object({ title, notes: notes.default(""), dueAt: dueAt.default(null) }).strict();

export async function createReminder(userId: string, input: z.infer<typeof createInput>) {
  const [row] = await db
    .insert(reminders)
    .values({ id: crypto.randomUUID(), userId, ...input, createdAt: Date.now() })
    .returning(shown);
  return row as Reminder;
}

export async function listReminders(userId: string, tab: Tab, now = Date.now()) {
  const mine = and(eq(reminders.userId, userId), eq(reminders.done, tab === "done"));
  const where =
    tab === "due"
      ? and(mine, lte(reminders.dueAt, now))
      : tab === "upcoming"
        ? and(mine, or(isNull(reminders.dueAt), gt(reminders.dueAt, now)))
        : mine;
  const order =
    tab === "done"
      ? [desc(reminders.createdAt)]
      : [sql`${reminders.dueAt} is null`, asc(reminders.dueAt), asc(reminders.createdAt)];
  return (await db.select(shown).from(reminders).where(where).orderBy(...order)) as Reminder[];
}

export async function dueCount(userId: string, now = Date.now()): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(reminders)
    .where(and(eq(reminders.userId, userId), eq(reminders.done, false), lte(reminders.dueAt, now)));
  return row?.n ?? 0;
}

export async function getReminder(userId: string, id: string) {
  const [row] = await db
    .select(shown)
    .from(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
  if (!row) throw notFound("reminder");
  return row as Reminder;
}

export const updateInput = z
  .object({
    id: z.string().min(1),
    title: title.optional(),
    notes: notes.optional(),
    dueAt: dueAt.optional(),
    done: z.boolean().optional(),
    snooze: z.enum(["1h", "tomorrow"]).optional(),
    timeZone: z.string().optional(),
  })
  .strict();

export async function updateReminder(
  user: { id: string; email: string },
  { id, snooze, timeZone, ...change }: z.infer<typeof updateInput>,
) {
  await getReminder(user.id, id);
  const set: Partial<typeof reminders.$inferInsert> = { ...change };
  if (snooze) {
    const member = await ensureMember(user);
    const zone = isTimeZone(timeZone) ? timeZone : member.timeZone;
    set.dueAt = snooze === "1h" ? Date.now() + 3_600_000 : tomorrowMorning(Date.now(), zone);
    set.done = false;
  }
  // A new due time means a new notice when it comes.
  if (set.dueAt !== undefined) set.notifiedAt = null;
  if (Object.keys(set).length === 0) return getReminder(user.id, id);
  const [row] = await db
    .update(reminders)
    .set(set)
    .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
    .returning(shown);
  if (!row) throw notFound("reminder");
  return row as Reminder;
}

export async function deleteReminder(userId: string, id: string) {
  const rows = await db
    .delete(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .returning({ id: reminders.id });
  if (rows.length === 0) throw notFound("reminder");
}

/**
 * Marks every open reminder that has come due and has no notice yet, in one
 * statement, so each is marked exactly once however often the cron runs.
 */
export async function markDue(now = Date.now()) {
  const marked = await db
    .update(reminders)
    .set({ notifiedAt: now })
    .where(and(eq(reminders.done, false), isNull(reminders.notifiedAt), lte(reminders.dueAt, now)))
    .returning({ id: reminders.id, userId: reminders.userId, title: reminders.title, notes: reminders.notes, dueAt: reminders.dueAt });
  if (marked.length === 0) return [];
  const owners = await db
    .select({ id: members.id, email: members.email, timeZone: members.timeZone })
    .from(members)
    .where(or(...marked.map((r) => eq(members.id, r.userId))));
  const byId = new Map(owners.map((o) => [o.id, o]));
  return marked.map((r) => ({ ...r, owner: byId.get(r.userId) ?? null }));
}
