import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as dictations from "@/server/dictations";
import * as members from "@/server/members";
import * as reminders from "@/server/reminders";
import * as vocabulary from "@/server/vocabulary";

// What the pages call. Each runs behind ensureUserMiddleware: `context.user`
// is the member the Gateway signed in, and every query takes their id.
// Recordings go to the /api routes instead, as multipart uploads.

const byId = z.object({ id: z.string().min(1) }).strict();

export const getShell = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    await members.ensureMember(context.user);
    return { due: await reminders.dueCount(context.user.id) };
  });

export const getSettings = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => members.publicSettings(await members.ensureMember(context.user)));

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => members.settingsInput.parse(data))
  .handler(({ data, context }) => members.updateSettings(context.user, data));

export const getHistory = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ q: z.string().max(200).default("") }).parse(data ?? {}))
  .handler(({ data, context }) => dictations.listDictations(context.user.id, data.q));

export const getDictation = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => byId.parse(data))
  .handler(async ({ data, context }) => {
    try {
      return await dictations.getDictation(context.user.id, data.id);
    } catch {
      return null;
    }
  });

export const saveDictationText = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => dictations.updateTextInput.parse(data))
  .handler(({ data, context }) => dictations.updateText(context.user.id, data));

export const repolishDictation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => dictations.repolishInput.parse(data))
  .handler(({ data, context }) => dictations.repolish(context.user.id, data));

export const editDictation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => dictations.editInput.parse(data))
  .handler(({ data, context }) => dictations.editByInstruction(context.user.id, data));

export const deleteDictation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => byId.parse(data))
  .handler(({ data, context }) => dictations.deleteDictation(context.user.id, data.id));

export const deleteAllDictations = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .handler(({ context }) => dictations.deleteAllDictations(context.user.id));

export const getVocabulary = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(({ context }) => vocabulary.listEntries(context.user.id));

export const addVocabulary = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => vocabulary.createEntryInput.parse(data))
  .handler(({ data, context }) => vocabulary.createEntry(context.user.id, data));

export const editVocabulary = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => vocabulary.updateEntryInput.parse(data))
  .handler(({ data, context }) => vocabulary.updateEntry(context.user.id, data));

export const deleteVocabulary = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => byId.parse(data))
  .handler(({ data, context }) => vocabulary.deleteEntry(context.user.id, data.id));

export const getReminders = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ tab: z.enum(reminders.TABS) }).parse(data))
  .handler(async ({ data, context }) => ({
    reminders: await reminders.listReminders(context.user.id, data.tab),
    due: await reminders.dueCount(context.user.id),
  }));

export const extractReminder = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => reminders.extractInput.parse(data))
  .handler(({ data, context }) => reminders.extract(context.user, data));

export const addReminder = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => reminders.createInput.parse(data))
  .handler(({ data, context }) => reminders.createReminder(context.user.id, data));

export const changeReminder = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => reminders.updateInput.parse(data))
  .handler(({ data, context }) => reminders.updateReminder(context.user, data));

export const removeReminder = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => byId.parse(data))
  .handler(({ data, context }) => reminders.deleteReminder(context.user.id, data.id));
