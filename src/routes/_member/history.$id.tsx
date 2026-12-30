import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "@/client/components/CopyButton";
import { PageHeader } from "@/client/components/PageHeader";
import { Section, panel } from "@/client/components/Section";
import { StyleSelect } from "@/client/components/StyleSelect";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/client/components/ui/alert-dialog";
import { Button } from "@/client/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/client/components/ui/empty";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { useRecorder } from "@/client/hooks/useRecorder";
import { STYLE_LABELS, clipForm, errorText, formatWhen, postForm, type StyleId } from "@/client/lib/api";
import {
  deleteDictation,
  editDictation,
  getDictation,
  repolishDictation,
  saveDictationText,
} from "@/serverFunctions/app";

export const Route = createFileRoute("/_member/history/$id")({
  loader: ({ params }) => getDictation({ data: { id: params.id } }),
  head: () => ({ meta: [{ title: "Dictation · Voice Dictation" }] }),
  component: DictationPage,
});

const backLink = (
  <Link
    to="/history"
    className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
  >
    <ChevronLeft className="size-4" aria-hidden />
    History
  </Link>
);

function DictationPage() {
  const dictation = Route.useLoaderData();
  if (!dictation) {
    return (
      <>
        <PageHeader title="Dictation" backLink={backLink} />
        <Empty className={panel} data-testid="not-found">
          <EmptyHeader>
            <EmptyTitle>Not found</EmptyTitle>
            <EmptyDescription>This dictation was deleted or isn't yours.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </>
    );
  }
  return <Editor key={dictation.id} dictation={dictation} />;
}

type Loaded = NonNullable<ReturnType<typeof Route.useLoaderData>>;

function Editor({ dictation }: { dictation: Loaded }) {
  const router = useRouter();
  const navigate = useNavigate();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(dictation.text);
  const [style, setStyle] = useState<StyleId>(dictation.style as StyleId);
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const recorder = useRecorder();

  useEffect(() => {
    setText(dictation.text);
    setStyle(dictation.style as StyleId);
  }, [dictation.text, dictation.style]);

  async function run(label: string, work: () => Promise<unknown>) {
    setBusy(label);
    setError(null);
    setSaved(false);
    try {
      await work();
      await router.invalidate();
      return true;
    } catch (cause) {
      setError(errorText(cause));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function speakInstruction() {
    setError(null);
    if (recorder.state === "recording") {
      const clip = await recorder.stop();
      if (clip.size === 0) return setError("The recording was empty. Try again.");
      setBusy("listen");
      try {
        const heard = await postForm<{ text: string }>("/api/transcribe", clipForm(clip));
        setInstruction(heard.text);
      } catch (cause) {
        setError(errorText(cause));
      } finally {
        setBusy(null);
      }
      return;
    }
    try {
      await recorder.start();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  function applyInstruction() {
    const el = area.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    void run("edit", () =>
      editDictation({ data: { id: dictation.id, start, end, instruction } }),
    ).then((ok) => ok && setInstruction(""));
  }

  const changed = text !== dictation.text;

  return (
    <>
      <PageHeader
        title="Dictation"
        backLink={backLink}
        description={
          <span>
            {formatWhen(dictation.createdAt)} · {STYLE_LABELS[dictation.style as StyleId]}
            {dictation.language ? ` · ${dictation.language}` : ""} · {dictation.wordCount}{" "}
            {dictation.wordCount === 1 ? "word" : "words"}
          </span>
        }
        actions={
          <>
            <CopyButton value={dictation.text} successMessage="Copied." size="sm" />
            <AlertDialog>
              <AlertDialogTrigger
                render={<Button variant="outline" size="sm" data-testid="delete-dictation" />}
              >
                Delete
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this dictation?</AlertDialogTitle>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    data-testid="confirm-delete"
                    onClick={() =>
                      void deleteDictation({ data: { id: dictation.id } }).then(() =>
                        navigate({ to: "/history" }),
                      )
                    }
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        }
      />

      <Section title="Text">
        <Textarea
          ref={area}
          rows={8}
          aria-label="Dictation text"
          data-testid="dictation-text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSaved(false);
          }}
        />
        <div className="flex items-center gap-3">
          <Button
            disabled={!changed || busy !== null}
            data-testid="save-text"
            onClick={() =>
              void run("save", () => saveDictationText({ data: { id: dictation.id, text } })).then(
                (ok) => ok && setSaved(true),
              )
            }
          >
            Save
          </Button>
          {saved ? (
            <span className="text-sm text-muted-foreground" data-testid="saved-note">
              Saved
            </span>
          ) : null}
        </div>
      </Section>

      <Section
        title="Change by instruction"
        description="Select part of the text, or nothing to change all of it."
      >
        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-0 flex-1"
            placeholder="Make this more formal"
            aria-label="Instruction"
            data-testid="instruction-input"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={recorder.state === "recording" ? "Stop" : "Speak the instruction"}
            disabled={busy !== null}
            onClick={() => void speakInstruction()}
          >
            {recorder.state === "recording" ? <Square aria-hidden /> : <Mic aria-hidden />}
          </Button>
          <Button
            disabled={!instruction.trim() || changed || busy !== null}
            data-testid="apply-instruction"
            onClick={applyInstruction}
          >
            {busy === "edit" ? "Rewriting…" : "Apply"}
          </Button>
        </div>
      </Section>

      <Section title="Polish again">
        <div className="flex flex-wrap items-center gap-2">
          <StyleSelect value={style} onChange={setStyle} testId="repolish-style" />
          <Button
            variant="outline"
            disabled={busy !== null}
            data-testid="repolish-button"
            onClick={() => void run("repolish", () => repolishDictation({ data: { id: dictation.id, style } }))}
          >
            {busy === "repolish" ? "Polishing…" : "Polish"}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Replaces the text, including your edits.</p>
      </Section>

      {error ? (
        <Alert variant="destructive" data-testid="dictation-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Section title="What you said">
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">{dictation.raw}</p>
      </Section>
    </>
  );
}
