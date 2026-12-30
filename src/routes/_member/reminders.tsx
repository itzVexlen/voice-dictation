import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { BellRing, Check, Mic, MoreHorizontal, RotateCcw, Square } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { Section, panel } from "@/client/components/Section";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/client/components/ui/empty";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { Textarea } from "@/client/components/ui/textarea";
import { useRecorder } from "@/client/hooks/useRecorder";
import { clipForm, errorText, formatWhen, postForm } from "@/client/lib/api";
import {
  addReminder,
  changeReminder,
  extractReminder,
  getReminders,
  removeReminder,
} from "@/serverFunctions/app";

const TABS = ["upcoming", "due", "done"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_member/reminders")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } =>
    TABS.includes(search.tab as Tab) && search.tab !== "upcoming" ? { tab: search.tab as Tab } : {},
  loaderDeps: ({ search }) => ({ tab: search.tab ?? "upcoming" }),
  loader: ({ deps }) => getReminders({ data: { tab: deps.tab } }),
  head: () => ({ meta: [{ title: "Reminders · Voice Dictation" }] }),
  component: Reminders,
});

type Reminder = ReturnType<typeof Route.useLoaderData>["reminders"][number];

interface Draft {
  title: string;
  notes: string;
  due: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
function toLocalInput(at: number | null): string {
  if (at === null) return "";
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const at = new Date(value).getTime();
  return Number.isNaN(at) ? null : at;
}
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function Reminders() {
  const { reminders, due } = Route.useLoaderData();
  const tab = Route.useSearch().tab ?? "upcoming";
  const navigate = useNavigate({ from: "/reminders" });
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRecorder();

  async function attempt(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function read(text: string) {
    const found = await extractReminder({ data: { text, timeZone: timeZone() } });
    setDraft({ title: found.title, notes: found.notes, due: found.due ?? "" });
  }

  async function speak() {
    setError(null);
    if (recorder.state === "recording") {
      const clip = await recorder.stop();
      if (clip.size === 0) return setError("The recording was empty. Try again.");
      await attempt(async () => {
        const heard = await postForm<{ text: string }>("/api/transcribe", clipForm(clip));
        setRequest(heard.text);
        await read(heard.text);
      });
      return;
    }
    try {
      await recorder.start();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    await attempt(async () => {
      await addReminder({
        data: { title: draft.title, notes: draft.notes, dueAt: fromLocalInput(draft.due) },
      });
      setDraft(null);
      setRequest("");
      await router.invalidate();
    });
  }

  return (
    <>
      <PageHeader title="Reminders" />

      <div className={`${panel} space-y-4 px-5 py-4`}>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void attempt(() => read(request));
          }}
        >
          <Input
            className="min-w-0 flex-1"
            aria-label="What to be reminded of"
            placeholder="Remind me to call Sam on Friday at 4"
            data-testid="reminder-request"
            value={request}
            onChange={(event) => setRequest(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={recorder.state === "recording" ? "Stop" : "Speak a reminder"}
            data-testid="reminder-mic"
            disabled={busy}
            onClick={() => void speak()}
          >
            {recorder.state === "recording" ? <Square aria-hidden /> : <Mic aria-hidden />}
          </Button>
          <Button type="submit" disabled={busy || !request.trim()} data-testid="extract-button">
            Next
          </Button>
          {draft ? null : (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDraft({ title: request, notes: "", due: "" })}
            >
              Fill in myself
            </Button>
          )}
        </form>

        {draft ? (
          <ReminderForm
            draft={draft}
            onChange={setDraft}
            onSubmit={(event) => void save(event)}
            onCancel={() => setDraft(null)}
            busy={busy}
            submitLabel="Save reminder"
            submitTestId="save-reminder"
          />
        ) : null}
      </div>

      {error ? (
        <Alert variant="destructive" data-testid="reminder-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Section title="Your reminders">
        <Tabs value={tab} onValueChange={(next) => void navigate({ search: { tab: next as Tab } })}>
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
            <TabsTrigger value="due">
              Due
              {due > 0 ? (
                <Badge variant="destructive" className="ml-1" data-testid="due-count">
                  {due}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="done">Done</TabsTrigger>
          </TabsList>
        </Tabs>
        {reminders.length === 0 ? (
          <Empty className={panel}>
            <EmptyHeader>
              <EmptyTitle>
                {tab === "due" ? "Nothing due" : tab === "done" ? "Nothing done yet" : "Nothing coming up"}
              </EmptyTitle>
              {tab === "upcoming" ? (
                <EmptyDescription>Say or type a reminder above.</EmptyDescription>
              ) : null}
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className={`${panel} divide-y divide-border`}>
            {reminders.map((reminder) => (
              <Row key={reminder.id} reminder={reminder} onError={setError} />
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function ReminderForm({
  draft,
  onChange,
  onSubmit,
  onCancel,
  busy,
  submitLabel,
  submitTestId,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
  busy: boolean;
  submitLabel: string;
  submitTestId: string;
}) {
  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <div className="space-y-1.5">
        <Label htmlFor={`${submitTestId}-title`}>Title</Label>
        <Input
          id={`${submitTestId}-title`}
          data-testid="reminder-title"
          value={draft.title}
          onChange={(event) => onChange({ ...draft, title: event.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${submitTestId}-notes`}>Notes</Label>
        <Textarea
          id={`${submitTestId}-notes`}
          rows={2}
          data-testid="reminder-notes"
          value={draft.notes}
          onChange={(event) => onChange({ ...draft, notes: event.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${submitTestId}-due`}>Due</Label>
        <Input
          id={`${submitTestId}-due`}
          type="datetime-local"
          className="w-fit"
          data-testid="reminder-due"
          value={draft.due}
          onChange={(event) => onChange({ ...draft, due: event.target.value })}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !draft.title.trim()} data-testid={submitTestId}>
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Row({ reminder, onError }: { reminder: Reminder; onError: (message: string | null) => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const overdue = !reminder.done && reminder.dueAt !== null && reminder.dueAt <= Date.now();

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    onError(null);
    try {
      await work();
      setEditing(null);
      await router.invalidate();
    } catch (cause) {
      onError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const change = (data: {
    title?: string;
    notes?: string;
    dueAt?: number | null;
    done?: boolean;
    snooze?: "1h" | "tomorrow";
    timeZone?: string;
  }) =>
    act(() => changeReminder({ data: { id: reminder.id, ...data } }));

  return (
    <li className="flex items-start justify-between gap-3 px-5 py-3" data-testid="reminder-row">
      <div className="min-w-0 space-y-0.5">
        <p className={reminder.done ? "text-muted-foreground line-through" : "font-medium"}>
          {reminder.title}
        </p>
        {reminder.notes ? <p className="text-sm text-muted-foreground">{reminder.notes}</p> : null}
        {reminder.dueAt !== null ? (
          <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            {overdue ? <BellRing className="size-3 text-destructive" aria-hidden /> : null}
            {formatWhen(reminder.dueAt)}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          data-testid={reminder.done ? "reopen-reminder" : "complete-reminder"}
          onClick={() => void change({ done: !reminder.done })}
        >
          {reminder.done ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
          {reminder.done ? "Reopen" : "Done"}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button size="icon-sm" variant="ghost" aria-label={`More for ${reminder.title}`} />}
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => void change({ snooze: "1h", timeZone: timeZone() })}>
              Snooze 1 hour
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void change({ snooze: "tomorrow", timeZone: timeZone() })}>
              Snooze until tomorrow 9:00
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                setEditing({
                  title: reminder.title,
                  notes: reminder.notes,
                  due: toLocalInput(reminder.dueAt),
                })
              }
            >
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => void act(() => removeReminder({ data: { id: reminder.id } }))}
            >
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit reminder</DialogTitle>
          </DialogHeader>
          {editing ? (
            <ReminderForm
              draft={editing}
              onChange={setEditing}
              busy={busy}
              submitLabel="Save"
              submitTestId="save-edit"
              onCancel={() => setEditing(null)}
              onSubmit={(event) => {
                event.preventDefault();
                void change({
                  title: editing.title,
                  notes: editing.notes,
                  dueAt: fromLocalInput(editing.due),
                });
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </li>
  );
}
