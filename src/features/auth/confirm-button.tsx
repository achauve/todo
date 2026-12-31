"use client";

import { useEffect, useId, useRef, useState } from "react";

import { BUTTON } from "./styles";

/** A button that asks before it acts, in place. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const questionId = useId();

  // The focus goes to the choice that loses nothing.
  useEffect(() => {
    if (isAsking) cancel.current?.focus();
  }, [isAsking]);

  if (!isAsking) {
    return (
      <button
        type="button"
        className={BUTTON}
        disabled={disabled}
        onClick={() => setIsAsking(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className="flex flex-col gap-2 rounded-md border border-input p-3"
    >
      <p id={questionId}>{question}</p>
      <div className="flex flex-wrap gap-2">
        <button
          ref={cancel}
          type="button"
          className={BUTTON}
          aria-describedby={questionId}
          onClick={() => setIsAsking(false)}
        >
          Annuler
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            setIsAsking(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
