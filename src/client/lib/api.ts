/** Sends a form to one of the app's JSON routes; a refusal becomes an Error with its message. */
export async function postForm<T>(path: string, form: FormData): Promise<T> {
  const response = await fetch(path, { method: "POST", body: form });
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) throw new Error(body?.error ?? "That didn't work. Try again.");
  return body as T;
}

export function clipForm(clip: Blob, fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  const ext = clip.type.includes("mp4") ? "mp4" : clip.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", clip, `clip.${ext}`);
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

export function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  // Server function validation errors arrive as a JSON list of issues.
  if (message.startsWith("[")) {
    try {
      const issues = JSON.parse(message) as { message?: string }[];
      if (issues[0]?.message) return issues[0].message;
    } catch {
      /* fall through */
    }
  }
  return message || "That didn't work. Try again.";
}

export const STYLE_LABELS = {
  clean: "Clean",
  email: "Email",
  message: "Message",
  notes: "Notes",
} as const;

export type StyleId = keyof typeof STYLE_LABELS;

export function formatWhen(at: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(at),
  );
}
