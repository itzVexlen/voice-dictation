import { createFileRoute } from "@tanstack/react-router";
import { api } from "@/server/http";
import { AppError } from "@/server/errors";
import { MAX_AUDIO_BYTES, deleteAllDictations, dictate, listDictations } from "@/server/dictations";

// The member's dictations. POST takes a recorded clip (`audio`) or typed
// `text`, plus an optional `style`, as multipart form data.
export const Route = createFileRoute("/api/dictations")({
  server: {
    handlers: {
      GET: api(({ request, user }) =>
        listDictations(user.id, new URL(request.url).searchParams.get("q") ?? ""),
      ),
      POST: api(async ({ request, user }) => {
        const length = Number(request.headers.get("content-length") ?? 0);
        if (length > MAX_AUDIO_BYTES + 64 * 1024)
          throw new AppError(413, "too_large", "That recording is over 25 MB (about 10 minutes). Record a shorter one.");
        const form = await request.formData().catch(() => {
          throw new AppError(400, "invalid", "Send the clip or text as form data.");
        });
        const audio = form.get("audio");
        const text = form.get("text");
        return dictate(user, {
          audio: audio instanceof File ? audio : null,
          text: typeof text === "string" ? text : null,
          style: form.get("style"),
        });
      }, 201),
      DELETE: api(async ({ user }) => {
        await deleteAllDictations(user.id);
        return { ok: true };
      }),
    },
  },
});
