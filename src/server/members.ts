import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members } from "@/db/schema";
import { STYLES, isTimeZone, type Style } from "./text";

export interface Member {
  id: string;
  email: string;
  defaultStyle: Style;
  privateMode: boolean;
  timeZone: string;
}

/** The member's own record, made the first time the Gateway sends them. */
export async function ensureMember(user: { id: string; email: string }): Promise<Member> {
  const [row] = await db
    .insert(members)
    .values({ id: user.id, email: user.email })
    .onConflictDoUpdate({ target: members.id, set: { email: user.email } })
    .returning();
  return row as Member;
}

export const settingsInput = z
  .object({
    defaultStyle: z.enum(STYLES).optional(),
    privateMode: z.boolean().optional(),
  })
  .strict();

export function publicSettings(m: Member) {
  return { defaultStyle: m.defaultStyle, privateMode: m.privateMode };
}

export async function updateSettings(
  user: { id: string; email: string },
  change: z.infer<typeof settingsInput>,
) {
  await ensureMember(user);
  if (Object.keys(change).length === 0) return publicSettings(await ensureMember(user));
  const [row] = await db
    .update(members)
    .set(change)
    .where(eq(members.id, user.id))
    .returning();
  return publicSettings(row as Member);
}

export async function rememberTimeZone(userId: string, timeZone: unknown) {
  if (!isTimeZone(timeZone)) return;
  await db.update(members).set({ timeZone }).where(eq(members.id, userId));
}
