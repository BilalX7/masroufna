import { useEffect, useRef, type MouseEvent, type PointerEvent, type SyntheticEvent } from "react";

export function useModalDialog(onDismiss: () => void, visible = true) {
  const ref = useRef<HTMLDialogElement>(null);
  const pointerOnBackdrop = useRef(false);

  useEffect(() => {
    if (!visible) return;
    const modal = ref.current;
    modal?.showModal();
    return () => modal?.close();
  }, [visible]);

  return {
    ref,
    onCancel(event: SyntheticEvent<HTMLDialogElement>) {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onDismiss();
    },
    onPointerDown(event: PointerEvent<HTMLDialogElement>) {
      pointerOnBackdrop.current = event.target === event.currentTarget;
    },
    onClick(event: MouseEvent<HTMLDialogElement>) {
      if (pointerOnBackdrop.current && event.target === event.currentTarget) onDismiss();
      pointerOnBackdrop.current = false;
    },
  };
}
