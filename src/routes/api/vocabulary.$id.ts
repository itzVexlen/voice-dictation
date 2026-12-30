import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { deleteEntry, updateEntry, updateEntryInput } from "@/server/vocabulary";

export const Route = createFileRoute("/api/vocabulary/$id")({
  server: {
    handlers: {
      PATCH: api(async ({ request, user, params }) => ({
        entry: await updateEntry(user.id, await readJson(request, updateEntryInput, { id: params.id })),
      })),
      DELETE: api(async ({ user, params }) => {
        await deleteEntry(user.id, params.id!);
        return { ok: true };
      }),
    },
  },
});
