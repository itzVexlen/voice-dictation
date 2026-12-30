# Voice Dictation

Speak, and get back clean text in the style you need, ready to copy. It also keeps your own vocabulary, a private history of what you dictated, and reminders you can set by voice.

Inspired by https://voiceos.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Record in the browser or paste rough text, and get a transcript plus polished text to copy.
- Pick a style (Clean, Email, Message or Notes), polish again in another style, or rewrite a selected part by instruction.
- Keep words and names spelled your way, and phrases that expand to exact text.
- Search, open, edit, copy and delete your own dictations, or turn on private mode to save nothing.
- Say or type a reminder, check what was understood, and get it flagged (and emailed) when it comes due.

Left out: accounts and sign-in, which your Gateway handles; the desktop and phone apps with a system-wide hotkey and typing into other apps; actions in other apps; search across the web and files; plans and billing.

## Setup

- Install: `pnpm install`, then `pnpm everyapp install <this repository's URL>` or, from a clone, `pnpm run deploy`.
- Run locally: `pnpm dev`. Test: `pnpm test` for unit tests; `checks/` holds the release suites.
- OpenAI (required): transcription and polishing go through your Gateway's OpenAI provider. Add a key with `pnpm everyapp provider add openai` (https://platform.openai.com/api-keys).
- Reminder emails (optional): set up your Gateway's email sender (`everyapp email set`); without it, due reminders show only in the app.
- The app has no secrets or settings of its own.

## Limitations

- Recordings are capped at 25 MB, about 10 minutes, and need a browser with microphone access.
- Text goes into other apps by copy and paste; there is no system-wide hotkey.
- Reminders are checked once a minute, so a notice can be up to a minute late.
- The checks use a local stand-in for OpenAI and mail; real calls to them were not part of local testing.
