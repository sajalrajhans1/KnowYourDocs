'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Matches `.dialog-*[data-closing]` in globals.css. */
const DIALOG_CLOSE_MS = 150;

/**
 * Confirmation for destructive actions: Cancel (focused, so Enter is safe)
 * and a red confirm button. Escape or a click outside cancels. Animates in
 * and out; the callbacks run once the exit animation ends.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Delete',
  onCancel,
  onConfirm,
}: {
  title: string;
  children: React.ReactNode;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [closing, setClosing] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const callbacks = useRef({ onCancel, onConfirm });
  callbacks.current = { onCancel, onConfirm };

  const close = (then: 'onCancel' | 'onConfirm') => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => callbacks.current[then](), DIALOG_CLOSE_MS);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current('onCancel');
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      data-closing={closing ? '' : undefined}
    >
      <div
        className="dialog-backdrop absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={() => close('onCancel')}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-body"
        className="dialog-panel relative w-full max-w-[400px] rounded-2xl border border-line bg-raised p-6 shadow-2xl shadow-black/50"
      >
        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-zinc-50">
          {title}
        </h2>
        <div id="confirm-dialog-body" className="mt-2 text-sm leading-relaxed text-zinc-400">
          {children}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            ref={cancelRef}
            onClick={() => close('onCancel')}
            className="h-10 rounded-full px-5 text-sm font-medium text-zinc-100 transition-colors hover:bg-hover"
          >
            Cancel
          </button>
          <button
            onClick={() => close('onConfirm')}
            className="h-10 rounded-full bg-red-600 px-5 text-sm font-medium text-white transition-colors hover:bg-red-500 active:scale-[0.98]"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A title quoted inside a dialog's body. */
export function Quoted({ children }: { children: React.ReactNode }) {
  return <span className="font-medium break-words text-zinc-100">“{children}”</span>;
}
