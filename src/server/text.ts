// Pure text and time helpers shared by the server code and its unit tests.

export const STYLES = ["clean", "email", "message", "notes"] as const;
export type Style = (typeof STYLES)[number];

export function isStyle(value: unknown): value is Style {
  return typeof value === "string" && (STYLES as readonly string[]).includes(value);
}

export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A case-insensitive whole-phrase pattern: no letter or digit may touch either end. */
function phrase(term: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "giu");
}

export interface VocabEntry {
  kind: string;
  term: string;
  replacement: string | null;
}

/**
 * The member's own spellings, then their replacement rules, longest phrase
 * first, each applied once over the text so a replacement is never replaced.
 */
export function applyVocabulary(text: string, entries: VocabEntry[]): string {
  const rules = entries
    .map((e) => ({
      term: e.term,
      to: e.kind === "replacement" ? (e.replacement ?? "") : e.term,
    }))
    .filter((r) => r.term.trim().length > 0)
    .sort((a, b) => b.term.length - a.term.length);
  if (rules.length === 0) return text;
  const byKey = new Map(rules.map((r) => [r.term.toLowerCase(), r.to]));
  const all = new RegExp(rules.map((r) => phrase(r.term).source).join("|"), "giu");
  return text.replace(all, (match) => byKey.get(match.toLowerCase()) ?? match);
}

/** Local wall-clock parts of `at` in `timeZone`. */
function localParts(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `at` as `YYYY-MM-DDTHH:mm` in `timeZone`. */
export function localDateTime(at: number, timeZone: string): string {
  const p = localParts(at, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

function offsetAt(at: number, timeZone: string): number {
  const p = localParts(at, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(at / 1000) * 1000;
}

/** A local `YYYY-MM-DDTHH:mm` in `timeZone` as epoch milliseconds, or null. */
export function fromLocalDateTime(local: string, timeZone: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const guess = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  if (Number.isNaN(guess)) return null;
  let at = guess - offsetAt(guess, timeZone);
  at = guess - offsetAt(at, timeZone);
  return at;
}

/** 9:00 tomorrow in `timeZone`. */
export function tomorrowMorning(now: number, timeZone: string): number {
  const p = localParts(now, timeZone);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const local = `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}T09:00`;
  return fromLocalDateTime(local, timeZone)!;
}
