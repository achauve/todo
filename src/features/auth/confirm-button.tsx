"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";

import { BUTTON } from "./styles";

/**
 * A button that asks before it acts, in place. It takes the focus back after
 * the answer: `disabled`, it stays reachable for that, and does nothing.
 */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  disabled = false,
  focusOnMount = false,
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  disabled?: boolean;
  /** For the one that comes back after a question asked elsewhere. */
  focusOnMount?: boolean;
  onConfirm: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const takesFocus = useRef(focusOnMount);
  // Layout effects, here and below: the focus has moved by the time the
  // question, or the button, shows. No key is lost in between.
  useLayoutEffect(() => {
    if (isAsking) takesFocus.current = true;
    else if (takesFocus.current) button.current?.focus();
  }, [isAsking]);

  if (!isAsking) {
    return (
      <button
        type="button"
        className={BUTTON}
        ref={button}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) setIsAsking(true);
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <Confirmation
      question={question}
      confirmLabel={confirmLabel}
      onCancel={() => setIsAsking(false)}
      onConfirm={() => {
        setIsAsking(false);
        onConfirm();
      }}
    />
  );
}

/** The question itself, for what asks without a button first. */
export function Confirmation({
  question,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  question: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const questionId = useId();

  // The focus goes to the choice that loses nothing.
  useLayoutEffect(() => cancel.current?.focus(), []);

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
          onClick={onCancel}
        >
          Annuler
        </button>
        <button type="button" className={BUTTON} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
