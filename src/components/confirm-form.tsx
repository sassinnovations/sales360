"use client";

import { useRef, useState } from "react";

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="confirm-layer" role="presentation">
      <div className="confirm-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title">{title}</h2>
        <p>{message}</p>
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn-primary" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmForm({
  action,
  title,
  message,
  confirmLabel = "Confirm",
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const submitter = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <form
      ref={formRef}
      action={action}
      className={className}
      onSubmit={(event) => {
        if (confirmed.current) {
          confirmed.current = false;
          return;
        }
        event.preventDefault();
        submitter.current = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
        setOpen(true);
      }}
    >
      {children}
      {open ? (
        <ConfirmDialog
          title={title}
          message={message}
          confirmLabel={confirmLabel}
          onCancel={() => setOpen(false)}
          onConfirm={() => {
            confirmed.current = true;
            setOpen(false);
            const button = submitter.current instanceof HTMLButtonElement ? submitter.current : undefined;
            formRef.current?.requestSubmit(button);
          }}
        />
      ) : null}
    </form>
  );
}
