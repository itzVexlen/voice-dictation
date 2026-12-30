import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { deleteDictation, getDictation, updateText, updateTextInput } from "@/server/dictations";

export const Route = createFileRoute("/api/dictations/$id")({
  server: {
    handlers: {
      GET: api(async ({ user, params }) => ({ dictation: await getDictation(user.id, params.id!) })),
      PATCH: api(async ({ request, user, params }) => ({
        dictation: await updateText(user.id, await readJson(request, updateTextInput, { id: params.id })),
      })),
      DELETE: api(async ({ user, params }) => {
        await deleteDictation(user.id, params.id!);
        return { ok: true };
      }),
    },
  },
});
