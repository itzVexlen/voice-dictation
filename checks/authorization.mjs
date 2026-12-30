// Authorization: private paths refuse anonymous and outsiders, members never
// reach each other's dictations, vocabulary, settings or reminders (the admin
// included), no public route exists, and the app has no sign-in of its own (X001).
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { fakeGateway, audioForm } from "./fake-gateway.mjs";

const json = (body) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
let runtime = await startRuntime(fakeGateway);
const call = async (path, role, init = {}) => {
  const response = await runtime.fetch(path, { role, ...init });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
};

try {
  expect(runtime.manifest.public ?? []).toEqual([]);
  await runtime.assertPrivateAccess(["/", "/history", "/reminders", "/vocabulary", "/settings",
    "/api/dictations", "/api/reminders", "/api/vocabulary", "/api/settings"]);
  for (const role of [undefined, "outsider"]) {
    expect([401, 403]).toContain((await call("/api/dictations", role, { method: "POST", body: audioForm({}) })).status);
    expect([401, 403]).toContain((await call("/api/reminders", role, { method: "POST", ...json({ title: "x" }) })).status);
    expect([401, 403]).toContain((await call("/api/vocabulary", role, { method: "POST", ...json({ kind: "word", term: "x" }) })).status);
    expect([401, 403]).toContain((await call("/api/transcribe", role, { method: "POST", body: audioForm({}) })).status);
  }

  // The member's private objects.
  const dictation = (await call("/api/dictations", "member", { method: "POST", body: audioForm({}) })).body.dictation;
  expect(dictation.id).toBeTruthy();
  const entry = (await call("/api/vocabulary", "member", { method: "POST", ...json({ kind: "replacement", term: "my phone", replacement: "+1 555 0100" }) })).body.entry;
  const reminder = (await call("/api/reminders", "member", { method: "POST", ...json({ title: "Renew passport", notes: "", dueAt: Date.now() + 3_600_000 }) })).body.reminder;
  expect((await call("/api/settings", "member", { method: "PUT", ...json({ privateMode: false, defaultStyle: "notes" }) })).status).toBe(200);

  // The owner is an admin and still sees none of it.
  for (const role of ["owner"]) {
    expect((await call("/api/dictations", role)).body.dictations).toEqual([]);
    expect((await call("/api/dictations?q=Kestrel", role)).body.dictations).toEqual([]);
    expect((await call("/api/dictations", role)).body.totalWords).toBe(0);
    expect((await call(`/api/dictations/${dictation.id}`, role)).status).toBe(404);
    expect((await call(`/api/dictations/${dictation.id}`, role, { method: "PATCH", ...json({ text: "taken" }) })).status).toBe(404);
    expect((await call(`/api/dictations/${dictation.id}/repolish`, role, { method: "POST", ...json({ style: "email" }) })).status).toBe(404);
    expect((await call(`/api/dictations/${dictation.id}/edit`, role, { method: "POST", ...json({ start: 0, end: 3, instruction: "shorter" }) })).status).toBe(404);
    expect((await call(`/api/dictations/${dictation.id}`, role, { method: "DELETE" })).status).toBe(404);
    expect((await call("/api/dictations", role, { method: "DELETE" })).status).toBe(200);
    expect((await call("/api/vocabulary", role)).body.entries).toEqual([]);
    expect((await call(`/api/vocabulary/${entry.id}`, role, { method: "PATCH", ...json({ replacement: "taken" }) })).status).toBe(404);
    expect((await call(`/api/vocabulary/${entry.id}`, role, { method: "DELETE" })).status).toBe(404);
    // The same term is the owner's own entry, not a duplicate of the member's.
    expect((await call("/api/vocabulary", role, { method: "POST", ...json({ kind: "word", term: "my phone" }) })).status).toBe(201);
    expect((await call("/api/reminders?tab=upcoming", role)).body.reminders).toEqual([]);
    expect((await call(`/api/reminders/${reminder.id}`, role)).status).toBe(404);
    expect((await call(`/api/reminders/${reminder.id}`, role, { method: "PATCH", ...json({ done: true }) })).status).toBe(404);
    expect((await call(`/api/reminders/${reminder.id}`, role, { method: "DELETE" })).status).toBe(404);
    expect((await call("/api/settings", role)).body.settings.defaultStyle).toBe("clean");
  }
  // A dictation the owner polishes uses the owner's vocabulary, not the member's.
  const ownerTyped = await call("/api/dictations", "owner", { method: "POST", body: (() => { const f = new FormData(); f.append("text", "call me on my phone"); return f; })() });
  expect(ownerTyped.body.text).not.toContain("555");

  // Still intact for the member after every attempt.
  const mine = await call(`/api/dictations/${dictation.id}`, "member");
  expect(mine.status).toBe(200);
  expect(mine.body.dictation.text).not.toBe("taken");
  expect((await call(`/api/reminders/${reminder.id}`, "member")).body.reminder.done).toBe(false);
  expect((await call("/api/vocabulary", "member")).body.entries.map((e) => e.replacement)).toEqual(["+1 555 0100"]);
  expect((await call("/api/settings", "member")).body.settings.defaultStyle).toBe("notes");

  // In the browser the owner gets a not-found page for the member's dictation.
  const ctx = await runtime.context("owner");
  const page = await ctx.newPage();
  await page.goto(`/history/${dictation.id}`);
  await expect(page.getByTestId("not-found")).toBeVisible();
  await expect(page.getByText("Kestrel")).toHaveCount(0);
  await ctx.close();

  // No sign-in of its own: no login pages, no password fields.
  for (const path of ["/login", "/signin", "/sign-in", "/signup", "/register", "/logout", "/auth/login"]) {
    const r = await call(path, "member");
    expect(r.status).toBe(404);
  }
  const home = await call("/", "member");
  expect(String(home.body)).not.toMatch(/type="password"/);
  expect(String(home.body)).not.toMatch(/sign in|log in/i);
} finally {
  await runtime.close();
}

// With no AI provider configured, a dictation fails with a message on the page.
runtime = await startRuntime();
try {
  const refused = await call("/api/dictations", "member", { method: "POST", body: (() => { const f = new FormData(); f.append("text", "hello there"); return f; })() });
  expect(refused.status).toBe(503);
  expect(refused.body.code).toBe("ai_not_configured");
  expect((await call("/api/dictations", "member")).body.dictations).toEqual([]);
  const ctx = await runtime.context("member");
  const page = await ctx.newPage();
  await page.goto("/");
  await page.getByTestId("dictate-text").fill("hello there");
  await page.getByTestId("polish-button").click();
  await expect(page.getByTestId("dictate-error")).toBeVisible();
  // No microphone in this browser: pressing Record shows a message, never a crash.
  await page.getByTestId("record-button").click();
  await expect(page.getByTestId("dictate-error")).toContainText(/microphone/i);
  await ctx.close();
  console.log("authorization: ok");
} finally {
  await runtime.close();
}
