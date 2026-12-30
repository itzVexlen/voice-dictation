import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { extract, extractInput } from "@/server/reminders";

// What the member asked for, as a title, notes and a local due time to confirm.
export const Route = createFileRoute("/api/reminders/extract")({
  server: {
    handlers: {
      POST: api(async ({ request, user }) => extract(user, await readJson(request, extractInput))),
    },
  },
});
