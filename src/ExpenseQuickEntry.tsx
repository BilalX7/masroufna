import { Check, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Language } from "../shared/expenses.ts";
import { latinDigits } from "../shared/money.ts";
import { Button, Input } from "./components/ui.tsx";
import { copy, numberText } from "./copy.ts";
import { recordExpenseAudio, type ExpenseRecording } from "./expense-audio.ts";
import { suggestExpense, type ExpenseSuggestion } from "./expense-suggestions.ts";
import { CategoryLabel } from "./components/CategoryMark.tsx";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";

type Recognition = {
  lang: string;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const maxLength = 300;

export function ExpenseQuickEntry({ lang, busy, audioTranscription, onApply }: {
  lang: Language;
  busy: boolean;
  audioTranscription?: boolean;
  onApply: (suggestion: ExpenseSuggestion) => void;
}) {
  const t = copy[lang];
  const { data, error, loading, refresh } = useWorkspaceCategories();
  const [text, setText] = useState("");
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "listening" | "transcribing">("idle");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const recording = useRef<ExpenseRecording | null>(null);

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    recording.current?.abort();
    recording.current = null;
  }, []);

  function preview(value: string) {
    setPreviewText(value.length <= maxLength ? value : "");
    refresh();
  }

  function toggleMicrophone() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    if (recording.current) {
      recording.current.stop();
      return;
    }

    setSpeechError(null);
    if (audioTranscription) {
      setPreviewText(null);
      setPhase("starting");
      recording.current = recordExpenseAudio({
        onPhase: setPhase,
        onTranscript: transcript => {
          recording.current = null;
          setPhase("idle");
          setText(latinDigits(transcript));
          preview(transcript);
        },
        onFailure: reason => {
          recording.current = null;
          setPhase("idle");
          setSpeechError({ permission: t.voicePermission, unavailable: t.voiceUnavailable, failed: t.voiceFailed }[reason]);
        },
      });
      return;
    }

    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechError(t.voiceUnavailable);
      return;
    }

    const current = new SpeechRecognition();
    let spoken = "";
    current.lang = lang === "ar" ? "ar-LB" : "en-US";
    current.interimResults = true;
    current.onresult = event => {
      if (recognition.current !== current) return;
      spoken = latinDigits(Array.from(event.results, result => result[0]?.transcript ?? "").join(" ").trim());
      setText(spoken);
      setPreviewText(null);
    };
    current.onerror = event => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setPhase("idle");
      setSpeechError(event.error === "not-allowed" || event.error === "service-not-allowed"
        ? t.voicePermission : t.voiceFailed);
    };
    current.onend = () => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setPhase("idle");
      if (spoken) preview(spoken);
      else setSpeechError(t.voiceFailed);
    };
    recognition.current = current;
    setPhase("listening");
    try {
      current.start();
    } catch {
      recognition.current = null;
      setPhase("idle");
      setSpeechError(t.voiceFailed);
    }
  }

  const listening = phase === "listening";
  const entryDisabled = busy || phase !== "idle";
  const status = {
    idle: t.voiceTitle,
    starting: t.voicePreparing,
    listening: audioTranscription ? t.voiceRecording : t.voiceListening,
    transcribing: t.voiceProcessing,
  }[phase];
  const suggestion = previewText === null || loading ? null : suggestExpense(previewText, error == null ? data : null);
  const canApply = Boolean(suggestion?.amount || suggestion?.currency || suggestion?.category);

  return <div className="expense-quick-entry grid gap-3 rounded-3xl p-4">
    <div className="flex items-center gap-3 sm:gap-4">
      <Button className="relative size-14 shrink-0 rounded-full p-0" aria-label={listening ? t.voiceStop : t.voiceStart}
        aria-describedby="expense-voice-privacy" aria-pressed={listening} disabled={busy || phase === "starting" || phase === "transcribing"}
        onClick={toggleMicrophone}>
        {listening ? <>
          <span className="pointer-events-none absolute inset-0 rounded-full bg-primary/40 motion-safe:animate-ping" aria-hidden />
          <Square className="relative" size={21} aria-hidden />
        </> : <Mic size={24} aria-hidden />}
      </Button>
      <div className="min-w-0">
        <p className="font-semibold" aria-live="polite">{status}</p>
        <p className="text-sm text-muted-foreground">{t.voiceExample}</p>
        <p id="expense-voice-privacy" className="mt-0.5 text-xs text-muted-foreground">{audioTranscription ? t.voiceCloudPrivacy : t.voicePrivacy}</p>
      </div>
    </div>
    <div className="flex gap-2">
      <Input className="expense-control min-w-0" dir="auto" maxLength={maxLength} value={text}
        aria-label={t.voiceInput} placeholder={t.voiceInput} disabled={entryDisabled}
        onChange={event => { setText(latinDigits(event.target.value)); setPreviewText(null); }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (text.trim()) preview(text);
          }
        }} />
      <Button variant="outline" className="expense-control shrink-0 rounded-full" disabled={entryDisabled || !text.trim()}
        onClick={() => preview(text)}>{t.voiceUnderstand}</Button>
    </div>
    {speechError && <p role="status" className="text-sm text-muted-foreground">{speechError}</p>}
    {previewText !== null && loading && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
    {suggestion && <div className="grid gap-2 rounded-2xl border border-border bg-card p-3" aria-live="polite">
      {canApply ? <>
        <p className="text-sm font-semibold text-primary">{t.voiceSuggestion}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dl className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-sm">
            {suggestion.amount && <div><dt className="sr-only">{t.amount}</dt><dd dir="ltr" className="numerals font-semibold">{numberText(suggestion.amount)}</dd></div>}
            {suggestion.currency && <div><dt className="sr-only">{t.currency}</dt><dd dir="ltr">{suggestion.currency}</dd></div>}
            {suggestion.category && <div className="min-w-0"><dt className="sr-only">{t.category}</dt><dd><CategoryLabel category={suggestion.category} lang={lang} /></dd></div>}
          </dl>
          <Button className="rounded-full" disabled={entryDisabled} onClick={() => { onApply(suggestion); setPreviewText(null); }}>
            <Check size={16} aria-hidden />{t.voiceApply}
          </Button>
        </div>
        {suggestion.amount && !suggestion.currency && <p className="text-sm text-muted-foreground">{t.voiceChooseCurrency}</p>}
      </> : <p className="text-sm text-muted-foreground">{t.voiceNoSuggestion}</p>}
    </div>}
  </div>;
}
