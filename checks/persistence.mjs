// Persistence: dictations, vocabulary, settings and reminders survive a restart.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { fakeGateway, audioForm } from "./fake-gateway.mjs";

const json = (body) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const runtime = await startRuntime(fakeGateway);
const get = async (path, role = "member", init = {}) => (await runtime.fetch(path, { role, ...init })).json();
try {
  await get("/api/vocabulary", "member", { method: "POST", ...json({ kind: "word", term: "Kestrel" }) });
  const { dictation } = await get("/api/dictations", "member", { method: "POST", body: audioForm({ style: "notes" }) });
  await get("/api/settings", "member", { method: "PUT", ...json({ defaultStyle: "email", privateMode: true }) });
  const { reminder } = await get("/api/reminders", "member", { method: "POST", ...json({ title: "Water the office plants", notes: "Both shelves", dueAt: Date.now() + 7_200_000 }) });

  await runtime.restart();

  const back = await get(`/api/dictations/${dictation.id}`);
  expect(back.dictation.text).toBe("- So I think we should ship the Kestrel onboarding flow on Friday");
  expect(back.dictation.style).toBe("notes");
  expect((await get("/api/vocabulary")).entries.map((e) => e.term)).toEqual(["Kestrel"]);
  const { settings } = await get("/api/settings");
  expect(settings).toMatchObject({ defaultStyle: "email", privateMode: true });
  const r = await get(`/api/reminders/${reminder.id}`);
  expect(r.reminder).toMatchObject({ title: "Water the office plants", notes: "Both shelves", done: false });

  const ctx = await runtime.context("member");
  const page = await ctx.newPage();
  await page.goto("/history");
  await expect(page.getByTestId("history-item")).toHaveCount(1);
  await ctx.close();
  console.log("persistence: ok");
} finally {
  await runtime.close();
}
