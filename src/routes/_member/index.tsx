import { Link, createFileRoute } from "@tanstack/react-router";
import { Mic, Square } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/client/components/CopyButton";
import { PageHeader } from "@/client/components/PageHeader";
import { Section, panel } from "@/client/components/Section";
import { StyleSelect } from "@/client/components/StyleSelect";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Spinner } from "@/client/components/ui/spinner";
import { Textarea } from "@/client/components/ui/textarea";
import { useRecorder } from "@/client/hooks/useRecorder";
import { clipForm, postForm, type StyleId } from "@/client/lib/api";
import { getSettings } from "@/serverFunctions/app";

export const Route = createFileRoute("/_member/")({
  loader: () => getSettings(),
  head: () => ({ meta: [{ title: "Dictate · Voice Dictation" }] }),
  component: Dictate,
});

interface Result {
  raw: string;
  text: string;
  saved: boolean;
  dictation: { id: string } | null;
}

function Dictate() {
  const settings = Route.useLoaderData();
  const [style, setStyle] = useState<StyleId>(settings.defaultStyle);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const recorder = useRecorder((clip) => void send(clipForm(clip, { style })));

  async function send(form: FormData) {
    setBusy(true);
    setError(null);
    try {
      setResult(await postForm<Result>("/api/dictations", form));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecording() {
    setError(null);
    if (recorder.state === "recording") {
      const clip = await recorder.stop();
      if (clip.size === 0) return setError("The recording was empty. Try again.");
      await send(clipForm(clip, { style }));
      return;
    }
    try {
      await recorder.start();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function submitTyped() {
    const form = new FormData();
    form.append("text", typed);
    form.append("style", style);
    void send(form);
  }

  const recording = recorder.state === "recording";

  return (
    <>
      <PageHeader
        title="Dictate"
        actions={
          <>
            {settings.privateMode ? (
              <Badge variant="secondary" data-testid="private-badge">
                Private mode
              </Badge>
            ) : null}
            <StyleSelect value={style} onChange={setStyle} testId="style-select" />
          </>
        }
      />

      <div className={`${panel} flex flex-col items-center gap-3 px-5 py-8`}>
        <Button
          size="lg"
          variant={recording ? "destructive" : "default"}
          className="rounded-full"
          disabled={busy}
          onClick={() => void toggleRecording()}
          data-testid={recording ? "stop-button" : "record-button"}
        >
          {recording ? <Square aria-hidden /> : <Mic aria-hidden />}
          {recording ? "Stop" : "Record"}
        </Button>
        {recording ? (
          <p className="text-sm text-muted-foreground">Listening…</p>
        ) : busy ? (
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Polishing…
          </p>
        ) : null}
      </div>

      <Section title="Or type">
        <Textarea
          data-testid="dictate-text"
          rows={4}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Type or paste rough text"
        />
        <Button
          variant="outline"
          disabled={busy || recording || !typed.trim()}
          onClick={submitTyped}
          data-testid="polish-button"
        >
          Polish text
        </Button>
      </Section>

      {error ? (
        <Alert variant="destructive" data-testid="dictate-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <Section
          title="Result"
          actions={
            <div className="flex items-center gap-2">
              {result.dictation ? (
                <Button
                  variant="ghost"
                  size="xs"
                  nativeButton={false}
                  render={<Link to="/history/$id" params={{ id: result.dictation.id }} />}
                >
                  Open
                </Button>
              ) : null}
              <CopyButton value={result.text} successMessage="Copied." />
            </div>
          }
        >
          <div className={`${panel} px-5 py-4`}>
            <p className="whitespace-pre-wrap" data-testid="result-text">
              {result.text}
            </p>
          </div>
          {result.saved ? null : (
            <p className="text-sm text-muted-foreground">Not saved: private mode is on.</p>
          )}
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-muted-foreground">What you said</h3>
            <p className="text-sm whitespace-pre-wrap text-muted-foreground" data-testid="result-raw">
              {result.raw}
            </p>
          </div>
        </Section>
      ) : null}
    </>
  );
}
