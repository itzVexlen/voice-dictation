// A local stand-in for the Gateway's AI proxy and mail service, so the suites
// can exercise successful calls. It holds no key and reaches nothing outside.
const source = String.raw`
const calls = [];
const json = (body, status = 200) => Response.json(body, { status });
const FILLERS = /\b(um+|uh+|like)\b,?\s*/gi;
function tidy(text) {
  let out = text.replace(FILLERS, "").replace(/\b(\w+)\s+\1\b/gi, "$1").replace(/\s+/g, " ").trim();
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (!/[.!?]$/.test(out)) out += ".";
  return out;
}
export default { async fetch(request) {
  const url = new URL(request.url);
  if (url.pathname === "/__calls") return json(calls);
  if (url.pathname.endsWith("/audio/transcriptions")) {
    const form = await request.formData();
    const file = form.get("file");
    const prompt = String(form.get("prompt") ?? "");
    calls.push({ path: url.pathname, model: form.get("model"), prompt, size: file?.size ?? 0 });
    if (!file || file.size < 200) return json({ text: "", language: "english" });
    const name = prompt.includes("Kestrel") ? "Kestrel" : "kestral";
    return json({ text: "um so I think we we should uh ship the " + name + " onboarding flow on Friday", language: "english" });
  }
  if (url.pathname.endsWith("/chat/completions")) {
    const body = await request.json();
    const system = body.messages.find((m) => m.role === "system")?.content ?? "";
    const user = body.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
    calls.push({ path: url.pathname, model: body.model, system, user });
    let content;
    if (system.includes("TASK: reminder")) {
      const now = /Current local time: (\d{4}-\d{2}-\d{2})T/.exec(system)?.[1] ?? "2030-01-01";
      const next = new Date(now + "T00:00:00Z"); next.setUTCDate(next.getUTCDate() + 1);
      content = JSON.stringify({ title: "Send Maya the launch deck", notes: "Include the pricing slide", due: next.toISOString().slice(0, 10) + "T09:00" });
    } else if (system.includes("TASK: edit")) {
      content = "Could you please review the draft by Thursday?";
    } else {
      const style = /STYLE: (\w+)/.exec(system)?.[1] ?? "clean";
      const clean = tidy(user);
      if (style === "email") content = "Hi team,\n\n" + clean + "\n\nThanks,";
      else if (style === "notes") content = "- " + clean.replace(/\.$/, "");
      else if (style === "message") content = clean.replace(/\.$/, "");
      else content = clean;
    }
    return json({ choices: [{ index: 0, message: { role: "assistant", content } }] });
  }
  if (url.pathname.includes("email")) {
    const body = await request.json();
    calls.push({ path: url.pathname, to: body.to, subject: body.subject, text: body.text });
    return json({ status: "delivered", messageId: "fake-" + calls.length });
  }
  const code = "integration_not_configured";
  return Response.json({ error: "Service Unavailable", code, message: "Not configured here." }, { status: 503, headers: { "x-everyapp-error": code } });
} };`;

export const FAKE = "fake-gateway";
export const fakeGateway = {
  bindings: { EVERY_APP_GATEWAY: { type: "worker", worker: FAKE } },
  workers: [{ config: { name: FAKE, compatibilityDate: "2025-01-01", manifest: { mainModule: "gateway.mjs", modules: { "gateway.mjs": { type: "esm", contents: source } } } } }],
};

export async function fakeCalls(runtime) {
  const worker = await runtime.mf.getWorker(FAKE);
  return (await worker.fetch("http://fake/__calls")).json();
}

// A clip big enough to count as speech for the stand-in; a tiny one as silence.
export function audioForm(fields, size = 4096, type = "audio/webm") {
  const form = new FormData();
  if (size > 0 || size === 0) form.append("audio", new Blob([new Uint8Array(size).fill(7)], { type }), "clip.webm");
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return form;
}
