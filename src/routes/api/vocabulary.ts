import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { createEntry, createEntryInput, listEntries } from "@/server/vocabulary";

export const Route = createFileRoute("/api/vocabulary")({
  server: {
    handlers: {
      GET: api(async ({ user }) => ({ entries: await listEntries(user.id) })),
      POST: api(
        async ({ request, user }) => ({
          entry: await createEntry(user.id, await readJson(request, createEntryInput)),
        }),
        201,
      ),
    },
  },
});
