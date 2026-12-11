import { Check, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { categories, type Language } from "../shared/expenses.ts";
import { Button, Input } from "./components/ui.tsx";
import { copy, numberText } from "./copy.ts";
import { suggestExpense, type ExpenseSuggestion } from "./expense-suggestions.ts";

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

export function ExpenseQuickEntry({ lang, busy, onApply }: {
  lang: Language;
  busy: boolean;
  onApply: (suggestion: ExpenseSuggestion) => void;
}) {
  const t = copy[lang];
  const [text, setText] = useState("");
  const [suggestion, setSuggestion] = useState<ExpenseSuggestion | null>(null);
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
  }, []);

  function preview(value: string) {
    setSuggestion(value.trim() && value.length <= maxLength ? suggestExpense(value) : {});
  }

  function toggleMicrophone() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }

    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    setSpeechError(null);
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
      spoken = Array.from(event.results, result => result[0]?.transcript ?? "").join(" ").trim();
      setText(spoken);
      setSuggestion(null);
    };
    current.onerror = event => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setListening(false);
      setSpeechError(event.error === "not-allowed" || event.error === "service-not-allowed"
        ? t.voicePermission : t.voiceFailed);
    };
    current.onend = () => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setListening(false);
      if (spoken) preview(spoken);
      else setSpeechError(t.voiceFailed);
    };
    recognition.current = current;
    setListening(true);
    try {
      current.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setSpeechError(t.voiceFailed);
    }
  }

  const canApply = Boolean(suggestion?.amount || suggestion?.currency || suggestion?.category);

  return <div className="expense-quick-entry grid gap-3 rounded-3xl p-4">
    <div className="flex items-center gap-3 sm:gap-4">
      <Button className="relative size-14 shrink-0 rounded-full p-0" aria-label={listening ? t.voiceStop : t.voiceStart}
        aria-describedby="expense-voice-privacy" aria-pressed={listening} disabled={busy} onClick={toggleMicrophone}>
        {listening ? <>
          <span className="pointer-events-none absolute inset-0 rounded-full bg-primary/40 motion-safe:animate-ping" aria-hidden />
          <Square className="relative" size={21} aria-hidden />
        </> : <Mic size={24} aria-hidden />}
      </Button>
      <div className="min-w-0">
        <p className="font-semibold" aria-live="polite">{listening ? t.voiceListening : t.voiceTitle}</p>
        <p className="text-sm text-muted-foreground">{t.voiceExample}</p>
        <p id="expense-voice-privacy" className="mt-0.5 text-xs text-muted-foreground">{t.voicePrivacy}</p>
      </div>
    </div>
    <div className="flex gap-2">
      <Input className="expense-control min-w-0" dir="auto" maxLength={maxLength} value={text}
        aria-label={t.voiceInput} placeholder={t.voiceInput} disabled={busy || listening}
        onChange={event => { setText(event.target.value); setSuggestion(null); }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (text.trim()) preview(text);
          }
        }} />
      <Button variant="outline" className="expense-control shrink-0 rounded-full" disabled={busy || listening || !text.trim()}
        onClick={() => preview(text)}>{t.voiceUnderstand}</Button>
    </div>
    {speechError && <p role="status" className="text-sm text-muted-foreground">{speechError}</p>}
    {suggestion && <div className="grid gap-2 rounded-2xl border border-border bg-card p-3" aria-live="polite">
      {canApply ? <>
        <p className="text-sm font-semibold text-primary">{t.voiceSuggestion}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dl className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {suggestion.amount && <div><dt className="sr-only">{t.amount}</dt><dd dir="ltr" className="numerals font-semibold">{numberText(suggestion.amount, lang)}</dd></div>}
            {suggestion.currency && <div><dt className="sr-only">{t.currency}</dt><dd dir="ltr">{suggestion.currency}</dd></div>}
            {suggestion.category && <div><dt className="sr-only">{t.category}</dt><dd>{categories[suggestion.category][lang]}</dd></div>}
          </dl>
          <Button className="rounded-full" disabled={busy || listening} onClick={() => { onApply(suggestion); setSuggestion(null); }}>
            <Check size={16} aria-hidden />{t.voiceApply}
          </Button>
        </div>
        {suggestion.amount && !suggestion.currency && <p className="text-sm text-muted-foreground">{t.voiceChooseCurrency}</p>}
      </> : <p className="text-sm text-muted-foreground">{t.voiceNoSuggestion}</p>}
    </div>}
  </div>;
}
