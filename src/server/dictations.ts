import { and, desc, eq, or, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dictations } from "@/db/schema";
import { polish, rewritePassage, transcribe } from "./ai";
import { AppError, notFound } from "./errors";
import { ensureMember } from "./members";
import { STYLES, applyVocabulary, countWords, isStyle, type Style } from "./text";
import { listEntries } from "./vocabulary";

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "video/webm", "video/mp4"];

export interface Dictation {
  id: string;
  raw: string;
  text: string;
  style: Style;
  language: string | null;
  wordCount: number;
  source: "voice" | "typed";
  createdAt: number;
  updatedAt: number;
}

const shown = {
  id: dictations.id,
  raw: dictations.raw,
  text: dictations.text,
  style: dictations.style,
  language: dictations.language,
  wordCount: dictations.wordCount,
  source: dictations.source,
  createdAt: dictations.createdAt,
  updatedAt: dictations.updatedAt,
};

export async function listDictations(userId: string, query = "") {
  const q = query.trim().slice(0, 200);
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const mine = eq(dictations.userId, userId);
  const rows = (await db
    .select(shown)
    .from(dictations)
    .where(
      q
        ? and(
            mine,
            or(
              sql`${dictations.text} like ${pattern} escape '\\'`,
              sql`${dictations.raw} like ${pattern} escape '\\'`,
            ),
          )
        : mine,
    )
    .orderBy(desc(dictations.createdAt), sql`rowid desc`)
    .limit(500)) as Dictation[];
  const [{ total }] = (await db
    .select({ total: sum(dictations.wordCount) })
    .from(dictations)
    .where(mine)) as [{ total: string | number | null }];
  return { dictations: rows, totalWords: Number(total ?? 0) };
}

export async function getDictation(userId: string, id: string): Promise<Dictation> {
  const [row] = await db
    .select(shown)
    .from(dictations)
    .where(and(eq(dictations.id, id), eq(dictations.userId, userId)));
  if (!row) throw notFound("dictation");
  return row as Dictation;
}

async function save(userId: string, id: string, change: { text: string; style?: Style }) {
  const [row] = await db
    .update(dictations)
    .set({ ...change, wordCount: countWords(change.text), updatedAt: Date.now() })
    .where(and(eq(dictations.id, id), eq(dictations.userId, userId)))
    .returning(shown);
  if (!row) throw notFound("dictation");
  return row as Dictation;
}

export const updateTextInput = z
  .object({ id: z.string().min(1), text: z.string().max(100_000) })
  .strict();

export function updateText(userId: string, { id, text }: z.infer<typeof updateTextInput>) {
  return save(userId, id, { text });
}

export async function deleteDictation(userId: string, id: string): Promise<void> {
  const rows = await db
    .delete(dictations)
    .where(and(eq(dictations.id, id), eq(dictations.userId, userId)))
    .returning({ id: dictations.id });
  if (rows.length === 0) throw notFound("dictation");
}

export async function deleteAllDictations(userId: string): Promise<void> {
  await db.delete(dictations).where(eq(dictations.userId, userId));
}

export interface DictateInput {
  audio?: File | null;
  text?: string | null;
  style?: unknown;
}

/** Check a clip before anything is sent anywhere. */
export function checkAudio(audio: File) {
  if (audio.size === 0) throw new AppError(400, "empty", "The recording was empty. Try again.");
  if (audio.size > MAX_AUDIO_BYTES)
    throw new AppError(413, "too_large", "That recording is over 25 MB (about 10 minutes). Record a shorter one.");
  const type = audio.type.split(";")[0]!.trim().toLowerCase();
  if (!AUDIO_TYPES.includes(type))
    throw new AppError(415, "unsupported", "Upload a WebM, Ogg or MP4 audio clip.");
}

/** Transcribe (or take typed text), polish, apply vocabulary, and save unless private. */
export async function dictate(user: { id: string; email: string }, input: DictateInput) {
  const member = await ensureMember(user);
  const style: Style = isStyle(input.style) ? input.style : member.defaultStyle;
  const vocabulary = await listEntries(user.id);
  let raw: string;
  let language: string | null = null;
  let source: Dictation["source"];
  if (input.audio) {
    checkAudio(input.audio);
    const heard = await transcribe(input.audio, vocabulary);
    if (!heard.text)
      throw new AppError(422, "no_speech", "No speech was heard in that recording.");
    raw = heard.text;
    language = heard.language;
    source = "voice";
  } else {
    raw = (input.text ?? "").trim();
    if (!raw) throw new AppError(400, "empty", "Record something or type some text first.");
    if (raw.length > 100_000) throw new AppError(413, "too_large", "That text is too long.");
    source = "typed";
  }
  const text = applyVocabulary(await polish(raw, style, vocabulary), vocabulary);
  if (member.privateMode) return { raw, text, style, language, saved: false, dictation: null };
  const now = Date.now();
  const [dictation] = await db
    .insert(dictations)
    .values({
      id: crypto.randomUUID(),
      userId: user.id,
      raw,
      text,
      style,
      language,
      wordCount: countWords(text),
      source,
      createdAt: now,
      updatedAt: now,
    })
    .returning(shown);
  return { raw, text, style, language, saved: true, dictation: dictation as Dictation };
}

export const repolishInput = z.object({ id: z.string().min(1), style: z.enum(STYLES) }).strict();

export async function repolish(userId: string, { id, style }: z.infer<typeof repolishInput>) {
  const current = await getDictation(userId, id);
  const vocabulary = await listEntries(userId);
  const text = applyVocabulary(await polish(current.raw, style, vocabulary), vocabulary);
  return save(userId, id, { text, style });
}

export const editInput = z
  .object({
    id: z.string().min(1),
    start: z.number().int().min(0),
    end: z.number().int().min(0),
    instruction: z.string().trim().min(1, "Say or type what to change.").max(2000),
  })
  .strict();

/** Rewrite only text[start, end) by the instruction; an empty selection means all of it. */
export async function editByInstruction(
  userId: string,
  { id, start, end, instruction }: z.infer<typeof editInput>,
) {
  const current = await getDictation(userId, id);
  const length = current.text.length;
  if (start > end || end > length)
    throw new AppError(400, "bad_selection", "That selection is outside the text.");
  const [from, to] = start === end ? [0, length] : [start, end];
  const passage = current.text.slice(from, to);
  if (!passage.trim()) throw new AppError(400, "bad_selection", "Select some text first.");
  const vocabulary = await listEntries(userId);
  const rewritten = applyVocabulary(
    await rewritePassage(passage, instruction, vocabulary),
    vocabulary,
  );
  const text = current.text.slice(0, from) + rewritten + current.text.slice(to);
  return save(userId, id, { text });
}
