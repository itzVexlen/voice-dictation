import { env } from "cloudflare:workers";
import { createGatewayFetch, providerBaseUrl } from "@every-app/sdk/server";
import { AppError } from "./errors";
import type { Style, VocabEntry } from "./text";

// Every model call goes through the Gateway's AI proxy to OpenAI; the Gateway
// holds the key. The audio is sent once and kept nowhere.
const PROVIDER = "openai";
const TRANSCRIBE_MODEL = "whisper-1";
const CHAT_MODEL = "gpt-4.1-mini";

const NOT_CONFIGURED = new AppError(
  503,
  "ai_not_configured",
  "Transcription isn't set up yet. An admin can add an OpenAI key on the Gateway: everyapp provider add openai",
);

function gatewayFetch(): typeof fetch {
  try {
    return createGatewayFetch({ env });
  } catch {
    throw NOT_CONFIGURED;
  }
}

async function call(path: string, init: RequestInit, failure: string) {
  let response: Response;
  try {
    response = await gatewayFetch()(`${providerBaseUrl(PROVIDER)}${path}`, init);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(502, "ai_failed", failure);
  }
  if (!response.ok) {
    const code =
      response.headers.get("x-everyapp-error") ??
      ((await response.clone().json().catch(() => null)) as { code?: string } | null)
        ?.code ??
      "";
    if (code.endsWith("_not_configured")) throw NOT_CONFIGURED;
    throw new AppError(502, "ai_failed", failure);
  }
  return response.json();
}

function words(entries: VocabEntry[]): string[] {
  return entries.filter((e) => e.kind === "word").map((e) => e.term);
}

export async function transcribe(
  audio: File,
  vocabulary: VocabEntry[],
): Promise<{ text: string; language: string | null }> {
  const form = new FormData();
  form.append("file", audio, audio.name || "clip.webm");
  form.append("model", TRANSCRIBE_MODEL);
  form.append("response_format", "verbose_json");
  const hints = words(vocabulary).join(", ").slice(0, 800);
  if (hints) form.append("prompt", hints);
  const body = (await call(
    "/v1/audio/transcriptions",
    { method: "POST", body: form },
    "Transcription failed. Try again.",
  )) as { text?: string; language?: string };
  return { text: (body.text ?? "").trim(), language: body.language ?? null };
}

async function chat(system: string, user: string, json = false): Promise<string> {
  const body = (await call(
    "/v1/chat/completions",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        ...(json ? { response_format: { type: "json_object" } } : {}),
      }),
    },
    "Polishing failed. Try again.",
  )) as { choices?: { message?: { content?: string } }[] };
  return (body.choices?.[0]?.message?.content ?? "").trim();
}

const STYLE_RULES: Record<Style, string> = {
  clean: "Write plain, well-formed sentences and paragraphs.",
  email:
    "Format it as an email body: a short greeting line, the message in paragraphs, and a sign-off line.",
  message: "Keep it short and casual, like a chat message. No greeting or sign-off.",
  notes: "Format it as a bulleted list, one idea per line, each starting with '- '.",
};

function vocabularyHint(entries: VocabEntry[]): string {
  const list = words(entries);
  return list.length
    ? `\nSpell these words and names exactly like this: ${list.join(", ")}.`
    : "";
}

export function polish(
  raw: string,
  style: Style,
  vocabulary: VocabEntry[],
): Promise<string> {
  const system = [
    "TASK: polish dictated speech.",
    `STYLE: ${style}`,
    "Remove filler words (um, uh, like, you know), false starts and repeated words. Fix grammar, punctuation and spelling.",
    "Keep the speaker's meaning, facts and language; never translate, answer or add content.",
    STYLE_RULES[style],
    "Reply with the finished text only.",
  ].join("\n") + vocabularyHint(vocabulary);
  return chat(system, raw);
}

export function rewritePassage(
  passage: string,
  instruction: string,
  vocabulary: VocabEntry[],
): Promise<string> {
  const system = [
    "TASK: edit a passage of the user's text by their instruction.",
    "Rewrite only the passage, keeping its language unless the instruction says otherwise.",
    "Reply with the rewritten passage only, no quotes or commentary.",
  ].join("\n") + vocabularyHint(vocabulary);
  return chat(system, `Instruction: ${instruction}\n\nPassage:\n${passage}`);
}

export async function extractReminder(
  request: string,
  timeZone: string,
  nowLocal: string,
): Promise<{ title: string; notes: string; due: string | null }> {
  const system = [
    "TASK: reminder. Turn the user's spoken request into one reminder.",
    `Current local time: ${nowLocal} (time zone ${timeZone}).`,
    'Reply with JSON: {"title": short task in imperative form, "notes": extra details or "", "due": local "YYYY-MM-DDTHH:mm" or null when no time is given}.',
    "Resolve relative dates such as tomorrow or next Friday against the current local time. A date with no time means 09:00.",
  ].join("\n");
  const content = await chat(system, request, true);
  let parsed: { title?: unknown; notes?: unknown; due?: unknown } = {};
  try {
    parsed = JSON.parse(content.replace(/^```(?:json)?|```$/g, "").trim());
  } catch {
    throw new AppError(502, "ai_failed", "Couldn't read that reminder. Try rewording it.");
  }
  const title = typeof parsed.title === "string" ? parsed.title.trim().slice(0, 200) : "";
  const due =
    typeof parsed.due === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(parsed.due)
      ? parsed.due
      : null;
  return {
    title: title || request.trim().slice(0, 200),
    notes: typeof parsed.notes === "string" ? parsed.notes.trim().slice(0, 2000) : "",
    due,
  };
}
