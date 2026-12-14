import { api } from "./api.ts";

type VoiceFailure = "permission" | "unavailable" | "failed";

export type ExpenseRecording = { stop(): void; abort(): void };

const recordingLimitMs = 12_000;
const formats = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export function recordExpenseAudio(callbacks: {
  onPhase: (phase: "listening" | "transcribing") => void;
  onTranscript: (transcript: string) => void;
  onFailure: (reason: VoiceFailure) => void;
}): ExpenseRecording {
  const controller = new AbortController();
  const { signal } = controller;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let limit: number | undefined;

  function releaseMicrophone() {
    window.clearTimeout(limit);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
  }

  function stop() {
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  function abort() {
    controller.abort();
    stop();
    releaseMicrophone();
  }

  function fail(reason: VoiceFailure) {
    if (signal.aborted) return;
    abort();
    callbacks.onFailure(reason);
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      fail("unavailable");
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        releaseMicrophone();
        return;
      }

      const mimeType = formats.find(format => MediaRecorder.isTypeSupported(format));
      const current = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder = current;
      const chunks: Blob[] = [];
      current.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      current.onerror = () => fail("failed");
      current.onstop = async () => {
        releaseMicrophone();
        if (signal.aborted) return;
        if (!chunks.length) {
          fail("failed");
          return;
        }
        callbacks.onPhase("transcribing");
        try {
          const { transcript } = await api.transcribeExpense(new Blob(chunks, { type: current.mimeType || chunks[0].type }), signal);
          if (signal.aborted) return;
          if (transcript) callbacks.onTranscript(transcript);
          else fail("failed");
        } catch {
          fail("failed");
        }
      };
      current.start();
      limit = window.setTimeout(stop, recordingLimitMs);
      callbacks.onPhase("listening");
    } catch (error) {
      const permissionDenied = error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name);
      fail(permissionDenied ? "permission" : "failed");
    }
  }

  queueMicrotask(() => { if (!signal.aborted) void start(); });
  return { stop, abort };
}
