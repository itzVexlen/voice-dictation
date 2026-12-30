import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { repolish, repolishInput } from "@/server/dictations";

export const Route = createFileRoute("/api/dictations/$id/repolish")({
  server: {
    handlers: {
      POST: api(async ({ request, user, params }) => ({
        dictation: await repolish(user.id, await readJson(request, repolishInput, { id: params.id })),
      })),
    },
  },
});
