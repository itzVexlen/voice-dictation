import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowRight, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { Section, panel } from "@/client/components/Section";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/client/components/ui/empty";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { errorText } from "@/client/lib/api";
import {
  addVocabulary,
  deleteVocabulary,
  editVocabulary,
  getVocabulary,
} from "@/serverFunctions/app";

export const Route = createFileRoute("/_member/vocabulary")({
  loader: () => getVocabulary(),
  head: () => ({ meta: [{ title: "Vocabulary · Voice Dictation" }] }),
  component: Vocabulary,
});

type Entry = ReturnType<typeof Route.useLoaderData>[number];

function Vocabulary() {
  const entries = Route.useLoaderData();
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [replacement, setReplacement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const value = replacement.trim();
      await addVocabulary({
        data: value
          ? { kind: "replacement", term, replacement: value }
          : { kind: "word", term },
      });
      setTerm("");
      setReplacement("");
      await router.invalidate();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Vocabulary"
        description="Names and words spelled your way, and phrases that expand to exact text."
      />

      <form onSubmit={(event) => void add(event)} className={`${panel} space-y-4 px-5 py-4`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="vocab-term">Word or spoken phrase</Label>
            <Input
              id="vocab-term"
              data-testid="vocab-term"
              placeholder="Kowalczyk"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vocab-replacement">Replace with (optional)</Label>
            <Input
              id="vocab-replacement"
              data-testid="vocab-replacement"
              placeholder="Exact text to insert"
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
            />
          </div>
        </div>
        <Button type="submit" disabled={busy || !term.trim()} data-testid="add-vocab">
          Add
        </Button>
      </form>

      {error ? (
        <Alert variant="destructive" data-testid="vocab-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Section title={`Entries (${entries.length} of 500)`}>
        {entries.length === 0 ? (
          <Empty className={panel}>
            <EmptyHeader>
              <EmptyTitle>No entries yet</EmptyTitle>
              <EmptyDescription>Add a name or a phrase above.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className={`${panel} divide-y divide-border`}>
            {entries.map((entry) => (
              <Row key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Row({ entry }: { entry: Entry }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [term, setTerm] = useState(entry.term);
  const [replacement, setReplacement] = useState(entry.replacement ?? "");
  const [error, setError] = useState<string | null>(null);

  async function act(work: () => Promise<unknown>) {
    setError(null);
    try {
      await work();
      setEditing(false);
      await router.invalidate();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  if (editing) {
    return (
      <li className="space-y-2 px-5 py-3" data-testid="vocab-row">
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Word or spoken phrase"
            className="min-w-0 flex-1"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
          {entry.kind === "replacement" ? (
            <Input
              aria-label="Replace with"
              className="min-w-0 flex-1"
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
            />
          ) : null}
          <Button
            size="sm"
            onClick={() =>
              void act(() =>
                editVocabulary({
                  data: {
                    id: entry.id,
                    term,
                    ...(entry.kind === "replacement" ? { replacement } : {}),
                  },
                }),
              )
            }
          >
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 px-5 py-3" data-testid="vocab-row">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{entry.term}</span>
        {entry.kind === "replacement" ? (
          <>
            <ArrowRight className="size-4 text-muted-foreground" aria-label="becomes" />
            <span className="break-all">{entry.replacement}</span>
          </>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${entry.term}`} onClick={() => setEditing(true)}>
          <Pencil />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Delete ${entry.term}`}
          onClick={() => void act(() => deleteVocabulary({ data: { id: entry.id } }))}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
