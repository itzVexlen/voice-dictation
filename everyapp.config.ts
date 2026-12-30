import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "voice-dictation",
  name: "Voice Dictation",
  description:
    "Speak and get clean, ready-to-paste text, with your own vocabulary, a private history and spoken reminders.",
  icon: "/icon.svg",
  access: "everyone",
  // cf build, with its output in the v0 directory (scripts/build-output-v0.mjs).
  build: "pnpm exec cf build && node scripts/build-output-v0.mjs",
  resources: {
    d1: ["DB"],
  },
  providers: [
    {
      id: "openai",
      why: "Transcribes recordings and rewrites them into each style.",
      docs: "https://platform.openai.com/api-keys",
    },
  ],
  ai: {
    models: ["whisper-1", "gpt-4.1-mini"],
  },
  capabilities: {
    email: {
      access: "write",
      why: "Emails each member when one of their reminders comes due.",
    },
  },
  features: {
    "reminder-email": {
      name: "Reminder emails",
      why: "Emails each member when one of their reminders comes due.",
      capabilities: ["email"],
    },
  },
});
