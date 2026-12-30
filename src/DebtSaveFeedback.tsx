import { useRef, useState } from "react";
import type { Debt } from "../shared/debts.ts";
import type { Language } from "../shared/expenses.ts";
import { failureCode } from "./api.ts";
import { copy, errorMessage } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Button } from "./components/ui.tsx";

export function useDebtSave<Input>({ submit, review, onSaved, onClose }: {
  submit: (input: Input, submissionId: string) => Promise<Debt>;
  review: (submissionId: string) => Promise<Debt | null>;
  onSaved: (debt: Debt) => void;
  onClose: (refresh: boolean) => void;
}) {
  const [submissionId] = useState(() => crypto.randomUUID());
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [shouldReload, setShouldReload] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewState, setReviewState] = useState<"idle" | "checking" | "missing" | "failed">("idle");

  function prepare() {
    if (inFlight.current) return false;
    if (needsReview) {
      setFailure("unavailable");
      return false;
    }
    setFailure(null);
    setReviewState("idle");
    return true;
  }

  function close() {
    if (!inFlight.current) onClose(shouldReload);
  }

  async function save(input: Input) {
    inFlight.current = true;
    setBusy(true);
    try {
      onSaved(await submit(input, submissionId));
    } catch (error) {
      const code = failureCode(error);
      if (code === "unavailable") setNeedsReview(true);
      if (code === "unavailable" || code === "conflict") setShouldReload(true);
      setFailure(code);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function checkSaved() {
    if (inFlight.current) return;
    inFlight.current = true;
    setReviewState("checking");
    try {
      const debt = await review(submissionId);
      if (debt) {
        onSaved(debt);
      } else {
        setNeedsReview(false);
        setReviewState("missing");
      }
    } catch {
      setReviewState("failed");
    } finally {
      inFlight.current = false;
    }
  }

  return { busy, failure, needsReview, reviewState, prepare, save, close, checkSaved, dismiss: () => setFailure(null) };
}

export function DebtSaveFeedback({ lang, kind, operation, retry }: {
  lang: Language; kind: "debt" | "repayment"; retry: () => void;
  operation: Pick<ReturnType<typeof useDebtSave>, "failure" | "reviewState" | "checkSaved" | "dismiss">;
}) {
  const t = copy[lang];
  const { failure, reviewState, checkSaved, dismiss } = operation;
  if (failure == null) return null;
  const repayment = kind === "repayment";
  const uncertain = failure === "unavailable";
  const checking = reviewState === "checking";
  const reviewDescription = {
    idle: repayment ? t.debtRepaymentSaveUncertain : t.debtSaveUncertain,
    checking: repayment ? t.debtRepaymentSaveUncertain : t.debtSaveUncertain,
    missing: repayment ? t.debtRepaymentNotRecorded : t.debtNotRecorded,
    failed: repayment ? t.debtRepaymentReviewFailed : t.debtReviewFailed,
  }[reviewState];
  const conflict = repayment ? t.debtRepaymentConflict : t.debtReplayConflict;
  return <ActionErrorDialog lang={lang} title={repayment ? t.debtRepaymentSaveFailed : t.debtSaveFailed}
    description={failure === "conflict" ? conflict : uncertain ? reviewDescription : errorMessage(failure, lang)}
    pending={checking} onDismiss={dismiss} actions={<>
      <Button variant="outline" disabled={checking} onClick={dismiss}>{t.backToDraft}</Button>
      {uncertain && (reviewState === "missing"
        ? <Button onClick={retry}>{t.retry}</Button>
        : <Button disabled={checking} onClick={() => void checkSaved()}>{checking ? t.loading : t.reviewRecords}</Button>)}
    </>} />;
}
