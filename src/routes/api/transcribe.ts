import { createFileRoute } from "@tanstack/react-router";
import { api } from "@/server/http";
import { AppError } from "@/server/errors";
import { transcribe } from "@/server/ai";
import { MAX_AUDIO_BYTES, checkAudio } from "@/server/dictations";
import { listEntries } from "@/server/vocabulary";

// A spoken instruction or reminder as text. Nothing is saved.
export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: api(async ({ request, user }) => {
        if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES + 64 * 1024)
          throw new AppError(413, "too_large", "That recording is over 25 MB (about 10 minutes). Record a shorter one.");
        const form = await request.formData().catch(() => {
          throw new AppError(400, "invalid", "Send the clip as form data.");
        });
        const audio = form.get("audio");
        if (!(audio instanceof File)) throw new AppError(400, "empty", "The recording was empty. Try again.");
        checkAudio(audio);
        const heard = await transcribe(audio, await listEntries(user.id));
        if (!heard.text) throw new AppError(422, "no_speech", "No speech was heard in that recording.");
        return heard;
      }),
    },
  },
});
