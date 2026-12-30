// Behavior: every frozen feature's main path (F001-F005), request-level checks
// on the server routes, one browser journey and a phone-sized smoke.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { fakeGateway, fakeCalls, audioForm } from "./fake-gateway.mjs";

const runtime = await startRuntime(fakeGateway);
const json = (body) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const call = async (path, role, init = {}) => {
  const response = await runtime.fetch(path, { role, ...init });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
};

try {
  // ---- F003: vocabulary and replacements ----
  const word = await call("/api/vocabulary", "member", { method: "POST", ...json({ kind: "word", term: "Kestrel" }) });
  expect(word.status).toBe(201);
  const dup = await call("/api/vocabulary", "member", { method: "POST", ...json({ kind: "word", term: "kestrel" }) });
  expect(dup.status).toBe(409);
  const rule = await call("/api/vocabulary", "member", { method: "POST", ...json({ kind: "replacement", term: "my email", replacement: "dana@northwind.example" }) });
  expect(rule.status).toBe(201);
  const editedRule = await call(`/api/vocabulary/${rule.body.entry.id}`, "member", { method: "PATCH", ...json({ replacement: "dana.reyes@northwind.example" }) });
  expect(editedRule.status).toBe(200);
  const tmp = await call("/api/vocabulary", "member", { method: "POST", ...json({ kind: "word", term: "Zephyrine" }) });
  expect((await call(`/api/vocabulary/${tmp.body.entry.id}`, "member", { method: "DELETE" })).status).toBe(200);
  const vocab = await call("/api/vocabulary", "member");
  expect(vocab.body.entries.map((e) => e.term).sort()).toEqual(["Kestrel", "my email"]);

  // ---- F001: recorded clip -> raw transcript + polished text, saved ----
  const spoken = await call("/api/dictations", "member", { method: "POST", body: audioForm({ style: "clean" }) });
  expect(spoken.status).toBe(201);
  expect(spoken.body.raw).toContain("Kestrel"); // vocabulary went to transcription as a hint
  expect(spoken.body.raw).toMatch(/^um so/);
  expect(spoken.body.text).toBe("So I think we should ship the Kestrel onboarding flow on Friday.");
  expect(spoken.body.saved).toBe(true);
  expect(spoken.body.dictation.language.toLowerCase()).toContain("english");
  const calls = await fakeCalls(runtime);
  const polishCall = calls.find((c) => c.path?.endsWith("/chat/completions"));
  expect(polishCall.system).toContain("Kestrel"); // and to polishing

  // errors
  expect((await call("/api/dictations", "member", { method: "POST", body: audioForm({}, 0) })).body.code).toBe("empty");
  const silent = await call("/api/dictations", "member", { method: "POST", body: audioForm({}, 50) });
  expect(silent.status).toBe(422);
  expect(silent.body.code).toBe("no_speech");
  const big = await call("/api/dictations", "member", { method: "POST", body: audioForm({}, 25 * 1024 * 1024 + 1) });
  expect(big.status).toBe(413);
  expect(big.body.code).toBe("too_large");
  const wrongType = await call("/api/dictations", "member", { method: "POST", body: audioForm({}, 4096, "text/plain") });
  expect(wrongType.status).toBe(415);

  // typed text, replacement rules applied after polishing, F002 styles
  const typed = await call("/api/dictations", "member", { method: "POST", body: (() => { const f = new FormData(); f.append("text", "uh send the notes to my email"); f.append("style", "email"); return f; })() });
  expect(typed.status).toBe(201);
  expect(typed.body.text).toBe("Hi team,\n\nSend the notes to dana.reyes@northwind.example.\n\nThanks,");
  expect(typed.body.dictation.style).toBe("email");

  // ---- F002: re-polish, edit by instruction, hand edit ----
  const id = spoken.body.dictation.id;
  const repolished = await call(`/api/dictations/${id}/repolish`, "member", { method: "POST", ...json({ style: "notes" }) });
  expect(repolished.status).toBe(200);
  expect(repolished.body.dictation.style).toBe("notes");
  expect(repolished.body.dictation.text).toBe("- So I think we should ship the Kestrel onboarding flow on Friday");
  const handEdited = await call(`/api/dictations/${id}`, "member", { method: "PATCH", ...json({ text: "Intro line. hey can you look at the draft. Closing line." }) });
  expect(handEdited.status).toBe(200);
  const start = "Intro line. ".length, end = start + "hey can you look at the draft.".length;
  const edited = await call(`/api/dictations/${id}/edit`, "member", { method: "POST", ...json({ start, end, instruction: "make this more formal" }) });
  expect(edited.status).toBe(200);
  expect(edited.body.dictation.text).toBe("Intro line. Could you please review the draft by Thursday? Closing line.");

  // default style from settings
  expect((await call("/api/settings", "member", { method: "PUT", ...json({ defaultStyle: "message" }) })).status).toBe(200);
  const byDefault = await call("/api/dictations", "member", { method: "POST", body: (() => { const f = new FormData(); f.append("text", "running ten minutes late"); return f; })() });
  expect(byDefault.body.dictation.style).toBe("message");
  expect(byDefault.body.text).toBe("Running ten minutes late");

  // ---- F004: history, search, stats, private mode, delete ----
  const list = await call("/api/dictations", "member");
  expect(list.status).toBe(200);
  expect(list.body.dictations.map((d) => d.id)[0]).toBe(byDefault.body.dictation.id); // newest first
  expect(list.body.dictations).toHaveLength(3);
  expect(list.body.totalWords).toBe(list.body.dictations.reduce((n, d) => n + d.wordCount, 0));
  const found = await call("/api/dictations?q=northwind", "member");
  expect(found.body.dictations.map((d) => d.id)).toEqual([typed.body.dictation.id]);
  expect((await call("/api/settings", "member", { method: "PUT", ...json({ privateMode: true }) })).status).toBe(200);
  const privateRun = await call("/api/dictations", "member", { method: "POST", body: audioForm({}) });
  expect(privateRun.status).toBe(201);
  expect(privateRun.body.saved).toBe(false);
  expect(privateRun.body.text).toContain("Kestrel");
  expect((await call("/api/dictations", "member")).body.dictations).toHaveLength(3);
  expect((await call("/api/settings", "member", { method: "PUT", ...json({ privateMode: false }) })).status).toBe(200);
  expect((await call(`/api/dictations/${typed.body.dictation.id}`, "member", { method: "DELETE" })).status).toBe(200);
  expect((await call(`/api/dictations/${typed.body.dictation.id}`, "member")).status).toBe(404);
  expect((await call("/api/dictations", "member", { method: "DELETE" })).status).toBe(200);
  expect((await call("/api/dictations", "member")).body.dictations).toHaveLength(0);

  // ---- F005: reminders ----
  const extracted = await call("/api/reminders/extract", "member", { method: "POST", ...json({ text: "remind me to send Maya the launch deck tomorrow at 9", timeZone: "Europe/Berlin" }) });
  expect(extracted.status).toBe(200);
  expect(extracted.body.title).toBe("Send Maya the launch deck");
  expect(extracted.body.due).toMatch(/^\d{4}-\d{2}-\d{2}T09:00$/);
  const fakeLog = (await fakeCalls(runtime)).filter((c) => c.system?.includes("TASK: reminder")).at(-1);
  expect(fakeLog.system).toContain("Europe/Berlin");
  const past = await call("/api/reminders", "member", { method: "POST", ...json({ title: "Call the venue", notes: "", dueAt: Date.now() - 60_000 }) });
  expect(past.status).toBe(201);
  const future = await call("/api/reminders", "member", { method: "POST", ...json({ title: "Book flights", notes: "Aisle seat", dueAt: Date.now() + 86_400_000 }) });
  expect(future.status).toBe(201);
  expect((await call("/api/reminders?tab=due", "member")).body.reminders.map((r) => r.title)).toEqual(["Call the venue"]);
  expect((await call("/api/reminders?tab=upcoming", "member")).body.reminders.map((r) => r.title)).toEqual(["Book flights"]);
  await runtime.scheduled("* * * * *");
  await runtime.scheduled("* * * * *");
  const mails = (await fakeCalls(runtime)).filter((c) => c.to);
  expect(mails).toHaveLength(1);
  expect(JSON.stringify(mails[0].to)).toContain("member@example.test");
  expect(mails[0].subject).toContain("Call the venue");
  const notified = await call(`/api/reminders/${past.body.reminder.id}`, "member");
  expect(notified.body.reminder.notifiedAt).not.toBeNull();
  const snoozed = await call(`/api/reminders/${past.body.reminder.id}`, "member", { method: "PATCH", ...json({ snooze: "1h" }) });
  expect(snoozed.status).toBe(200);
  expect(snoozed.body.reminder.dueAt).toBeGreaterThan(Date.now() + 50 * 60_000);
  expect(snoozed.body.reminder.notifiedAt).toBeNull();
  const tomorrow = await call(`/api/reminders/${future.body.reminder.id}`, "member", { method: "PATCH", ...json({ snooze: "tomorrow" }) });
  expect(tomorrow.status).toBe(200);
  const done = await call(`/api/reminders/${future.body.reminder.id}`, "member", { method: "PATCH", ...json({ done: true }) });
  expect(done.body.reminder.done).toBe(true);
  expect((await call("/api/reminders?tab=done", "member")).body.reminders.map((r) => r.title)).toEqual(["Book flights"]);
  const reopened = await call(`/api/reminders/${future.body.reminder.id}`, "member", { method: "PATCH", ...json({ done: false, title: "Book flights to Lisbon" }) });
  expect(reopened.body.reminder.done).toBe(false);
  expect(reopened.body.reminder.title).toBe("Book flights to Lisbon");
  expect((await call(`/api/reminders/${future.body.reminder.id}`, "member", { method: "DELETE" })).status).toBe(200);
  expect((await call(`/api/reminders/${future.body.reminder.id}`, "member")).status).toBe(404);

  // ---- Browser journey (owner) ----
  const context = await runtime.context("owner");
  const page = await context.newPage();
  await page.goto("/");
  await runtime.assertBackLink(page);
  await expect(page.getByTestId("record-button")).toBeVisible();

  // vocabulary
  await page.getByRole("link", { name: "Vocabulary" }).click();
  await expect(page).toHaveURL(/\/vocabulary$/);
  await page.getByTestId("vocab-term").fill("Kestrel");
  await page.getByTestId("add-vocab").click();
  await expect(page.getByTestId("vocab-row").filter({ hasText: "Kestrel" })).toBeVisible();
  await page.getByTestId("vocab-term").fill("my calendar link");
  await page.getByTestId("vocab-replacement").fill("cal.northwind.example/priya");
  await page.getByTestId("add-vocab").click();
  await expect(page.getByTestId("vocab-row").filter({ hasText: "cal.northwind.example/priya" })).toBeVisible();
  await page.getByTestId("vocab-term").fill("kestrel");
  await page.getByTestId("add-vocab").click();
  await expect(page.getByTestId("vocab-error")).toBeVisible();

  // settings
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByTestId("private-mode").click();
  await expect(page.getByTestId("private-mode")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("private-mode").click();
  await expect(page.getByTestId("private-mode")).toHaveAttribute("aria-checked", "false");

  // dictate by typing
  await page.getByRole("link", { name: "Dictate" }).click();
  await page.getByTestId("dictate-text").fill("um so the kestrel beta opens on Monday and uh we we need three more testers");
  await page.getByTestId("polish-button").click();
  await expect(page.getByTestId("result-text")).toHaveText("So the Kestrel beta opens on Monday and we need three more testers.");
  await expect(page.getByTestId("result-raw")).toContainText("um so the kestrel beta");

  // history: open, re-polish, edit by instruction
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByTestId("total-words")).toBeVisible();
  await page.getByTestId("history-search").fill("beta");
  await expect(page.getByTestId("history-item")).toHaveCount(1);
  await page.getByTestId("history-item").first().click();
  await expect(page.getByTestId("dictation-text")).toHaveValue("So the Kestrel beta opens on Monday and we need three more testers.");
  await page.getByTestId("dictation-text").fill("Thanks for the update. hey can you look at the draft. Talk soon.");
  await page.getByTestId("save-text").click();
  await expect(page.getByTestId("saved-note")).toBeVisible();
  await page.getByTestId("dictation-text").evaluate((el) => el.setSelectionRange(23, 53));
  await page.getByTestId("instruction-input").fill("make this more formal");
  await page.getByTestId("apply-instruction").click();
  await expect(page.getByTestId("dictation-text")).toHaveValue("Thanks for the update. Could you please review the draft by Thursday? Talk soon.");

  // reminders
  await page.getByRole("link", { name: /Reminders/ }).click();
  await page.getByTestId("reminder-request").fill("remind me to send Maya the launch deck tomorrow at 9");
  await page.getByTestId("extract-button").click();
  await expect(page.getByTestId("reminder-title")).toHaveValue("Send Maya the launch deck");
  await expect(page.getByTestId("reminder-due")).toHaveValue(/T09:00$/);
  await page.getByTestId("save-reminder").click();
  await expect(page.getByTestId("reminder-row").filter({ hasText: "Send Maya the launch deck" })).toBeVisible();

  // final: a polished email on screen
  await page.getByRole("link", { name: "Dictate" }).click();
  await page.getByTestId("style-select").click();
  await page.getByRole("option", { name: "Email" }).click();
  await page.getByTestId("dictate-text").fill("um the kestrel pilot went well and uh the team wants to roll it out to the Lisbon office next month you can grab a slot at my calendar link");
  await page.getByTestId("polish-button").click();
  await expect(page.getByTestId("result-text")).toContainText("Hi team,");
  await expect(page.getByTestId("result-text")).toContainText("cal.northwind.example/priya");
  await page.mouse.move(0, 0);
  await runtime.screenshot(page);
  await context.close();

  // ---- phone-sized smoke ----
  const phone = await runtime.context("member", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const small = await phone.newPage();
  await small.goto("/");
  await expect(small.getByTestId("record-button")).toBeVisible();
  await expect(small.getByTestId("dictate-text")).toBeVisible();
  await small.goto("/reminders");
  await expect(small.getByRole("tab", { name: "Upcoming" })).toBeVisible();
  await phone.close();
  console.log("behavior: ok");
} finally {
  await runtime.close();
}
