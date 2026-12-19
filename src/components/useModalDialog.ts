import { useEffect, useRef, type MouseEvent, type PointerEvent, type SyntheticEvent } from "react";

export function useModalDialog(onDismiss: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const pointerOnBackdrop = useRef(false);

  useEffect(() => {
    const modal = ref.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  return {
    ref,
    onCancel(event: SyntheticEvent<HTMLDialogElement>) {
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
