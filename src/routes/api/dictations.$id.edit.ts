import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { editByInstruction, editInput } from "@/server/dictations";

// Rewrites text[start, end) of the dictation by the instruction.
export const Route = createFileRoute("/api/dictations/$id/edit")({
  server: {
    handlers: {
      POST: api(async ({ request, user, params }) => ({
        dictation: await editByInstruction(user.id, await readJson(request, editInput, { id: params.id })),
      })),
    },
  },
});
