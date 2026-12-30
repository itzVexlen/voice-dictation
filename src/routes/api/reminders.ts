import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { TABS, createInput, createReminder, dueCount, listReminders, type Tab } from "@/server/reminders";

export const Route = createFileRoute("/api/reminders")({
  server: {
    handlers: {
      GET: api(async ({ request, user }) => {
        const asked = new URL(request.url).searchParams.get("tab");
        const tab: Tab = (TABS as readonly string[]).includes(asked ?? "") ? (asked as Tab) : "upcoming";
        return { tab, reminders: await listReminders(user.id, tab), due: await dueCount(user.id) };
      }),
      POST: api(
        async ({ request, user }) => ({
          reminder: await createReminder(user.id, await readJson(request, createInput)),
        }),
        201,
      ),
    },
  },
});
