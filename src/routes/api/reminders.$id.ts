import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { deleteReminder, getReminder, updateInput, updateReminder } from "@/server/reminders";

export const Route = createFileRoute("/api/reminders/$id")({
  server: {
    handlers: {
      GET: api(async ({ user, params }) => ({ reminder: await getReminder(user.id, params.id!) })),
      PATCH: api(async ({ request, user, params }) => ({
        reminder: await updateReminder(user, await readJson(request, updateInput, { id: params.id })),
      })),
      DELETE: api(async ({ user, params }) => {
        await deleteReminder(user.id, params.id!);
        return { ok: true };
      }),
    },
  },
});
