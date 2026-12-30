import { createFileRoute } from "@tanstack/react-router";
import { api, readJson } from "@/server/http";
import { ensureMember, publicSettings, settingsInput, updateSettings } from "@/server/members";

export const Route = createFileRoute("/api/settings")({
  server: {
    handlers: {
      GET: api(async ({ user }) => ({ settings: publicSettings(await ensureMember(user)) })),
      PUT: api(async ({ request, user }) => ({
        settings: await updateSettings(user, await readJson(request, settingsInput)),
      })),
    },
  },
});
