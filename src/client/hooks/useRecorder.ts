import { useCallback, useEffect, useRef, useState } from "react";

const MAX_MS = 10 * 60 * 1000;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type RecorderState = "idle" | "recording";

function micMessage(error: unknown): string {
  const name = (error as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access is blocked. Allow it for this site in your browser, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found.";
  return "The microphone couldn't be started.";
}

/**
 * Records from the microphone. `stop()` resolves with the clip; recording
 * stops by itself after ten minutes and hands the clip to `onAutoStop`.
 */
export function useRecorder(onAutoStop?: (clip: Blob) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef<((clip: Blob) => void) | null>(null);

  const finish = useCallback(() => {
    const active = recorder.current;
    if (!active) return;
    active.stream.getTracks().forEach((t) => t.stop());
    if (timer.current) clearTimeout(timer.current);
    recorder.current = null;
    setState("idle");
  }, []);

  useEffect(() => () => finish(), [finish]);

  async function start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
      throw new Error("No microphone is available in this browser.");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      throw new Error(micMessage(error));
    }
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const media = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    media.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data);
    };
    media.onstop = () => {
      const clip = new Blob(chunks.current, { type: media.mimeType || "audio/webm" });
      finish();
      const resolve = done.current;
      done.current = null;
      if (resolve) resolve(clip);
      else onAutoStop?.(clip);
    };
    recorder.current = media;
    media.start();
    setState("recording");
    timer.current = setTimeout(() => media.state !== "inactive" && media.stop(), MAX_MS);
  }

  function stop(): Promise<Blob> {
    return new Promise((resolve) => {
      const media = recorder.current;
      if (!media || media.state === "inactive") return resolve(new Blob([]));
      done.current = resolve;
      media.stop();
    });
  }

  return { state, start, stop };
}
