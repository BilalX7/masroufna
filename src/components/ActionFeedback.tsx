import { AlertCircle, AlertTriangle, Check, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Language } from "../../shared/expenses.ts";
import { copy } from "../i18n/copy.ts";
import { useModalDialog } from "./useModalDialog.ts";
import "./action-feedback.css";

type SuccessMessage = { title: string; detail: ReactNode };
const FeedbackContext = createContext<{ showSuccess: (message: SuccessMessage) => void; dismissSuccess: () => void } | null>(null);

export function ActionFeedbackProvider({ lang, children, initialSuccess }: { lang: Language; children: ReactNode; initialSuccess?: SuccessMessage }) {
  const [success, setSuccess] = useState<(SuccessMessage & { sequence: number }) | null>(null);
  const initialNotice = useRef(initialSuccess);
  const [modal, setModal] = useState<HTMLDialogElement | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const showSuccess = useCallback((message: SuccessMessage) => {
    setSuccess(previous => ({ ...message, sequence: (previous?.sequence ?? 0) + 1 }));
  }, []);
  const dismissSuccess = useCallback(() => setSuccess(null), []);
  useEffect(() => {
    if (initialNotice.current) {
      showSuccess(initialNotice.current);
      initialNotice.current = undefined;
    }
  }, [showSuccess]);
  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(current => current === success ? null : current), 2200);
    return () => window.clearTimeout(timeout);
  }, [success]);
  useLayoutEffect(() => {
    if (!success) { setModal(null); return; }
    const locateModal = () => {
      const activeModal = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].at(-1) ?? null;
      if (activeModal?.getAttribute("role") === "alertdialog") {
        setSuccess(current => current === success ? null : current);
        setModal(null);
      } else setModal(activeModal);
    };
    locateModal();
    const observer = new MutationObserver(locateModal);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [success]);
  useLayoutEffect(() => {
    if (modal?.open && modal.isConnected && success && !region.current?.matches(":popover-open")) region.current?.showPopover();
  }, [modal, success]);

  const notice = <div ref={region} popover={modal ? "manual" : undefined} className="action-feedback-region" aria-live="polite" aria-atomic="true">
      {success && <div key={success.sequence} role="status" className="action-feedback-success">
        <span className="action-feedback-icon" aria-hidden="true"><Check strokeWidth={2.1} /></span>
        <div className="min-w-0 flex-1"><p className="action-feedback-title">{success.title}</p><div className="action-feedback-detail">{success.detail}</div></div>
        <button type="button" className="action-feedback-close" aria-label={copy[lang].close} onClick={dismissSuccess}><X size={18} aria-hidden="true" /></button>
      </div>}
    </div>;
  return <FeedbackContext.Provider value={{ showSuccess, dismissSuccess }}>
    {children}
    {modal ? createPortal(notice, modal) : notice}
  </FeedbackContext.Provider>;
}

export function useActionFeedback() {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error("Action feedback requires its provider.");
  return feedback;
}

export function ActionFeedbackDialog({ lang, title, description, children, actions, onDismiss, resolved = false, warning = false, pending = false }: {
  lang: Language; title: string; description: string; children?: ReactNode; actions: ReactNode; onDismiss: () => void; resolved?: boolean; warning?: boolean; pending?: boolean;
}) {
  const id = useId();
  const { dismissSuccess } = useActionFeedback();
  const dialog = useModalDialog(close);
  useEffect(dismissSuccess, [dismissSuccess]);

  function close() {
    if (pending) return;
    dialog.ref.current?.close();
    onDismiss();
  }

  return <dialog {...dialog} onClick={warning ? undefined : dialog.onClick} className="action-feedback-dialog" data-resolved={resolved} data-warning={warning || undefined} role="alertdialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onKeyDown={event => {
    if (event.key !== "Escape") return;
    // Prevent the same Escape press from dismissing an underlying native dialog.
    event.preventDefault();
    event.stopPropagation();
    close();
  }}>
    {!warning && <button type="button" autoFocus className="action-feedback-close" aria-label={copy[lang].close} onClick={close}><X size={18} aria-hidden="true" /></button>}
    <span className="action-feedback-icon" aria-hidden="true">{resolved ? <Check strokeWidth={2.1} /> : warning ? <AlertTriangle strokeWidth={2.1} /> : <AlertCircle strokeWidth={2.1} />}</span>
    <h2 id={`${id}-title`} className="action-feedback-title">{title}</h2>
    <p id={`${id}-description`} className="action-feedback-detail">{description}</p>
    {children}
    <div className="action-feedback-actions">{actions}</div>
  </dialog>;
}

export { ActionFeedbackDialog as ActionErrorDialog };
