import { sendEmail } from "@every-app/sdk/server";
import { markDue } from "./reminders";

/** The minute cron: mark reminders that came due, and email their owners when mail is set up. */
export async function runCron(env: object, now = Date.now()) {
  const due = await markDue(now);
  for (const reminder of due) {
    if (!reminder.owner) continue;
    const when = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: reminder.owner.timeZone,
    }).format(new Date(reminder.dueAt ?? now));
    try {
      await sendEmail({
        env,
        for: { background: true },
        message: {
          to: reminder.owner.email,
          subject: `Reminder: ${reminder.title}`,
          text: [reminder.title, reminder.notes, `Due ${when}`].filter(Boolean).join("\n\n"),
        },
      });
    } catch (error) {
      // Mail not set up, or refused: the in-app badge still shows it.
      console.warn("reminder email not sent", (error as Error).message);
    }
  }
}
