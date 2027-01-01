"use client";

import { useRef, useState, type ComponentProps } from "react";

import { ConfirmDialog } from "@/components/panel";
import { Button } from "@/components/ui/button";

/**
 * A button that asks before it acts. It takes the focus back after the answer:
 * `disabled`, it stays reachable for that, and does nothing.
 */
export function ConfirmButton({
  title,
  text,
  action,
  disabled = false,
  onConfirm,
  children,
  ...button
}: Omit<ComponentProps<typeof Button>, "onClick" | "title"> & {
  /** The question. */
  title: string;
  /** What follows from a yes. */
  text: string;
  /** The yes. */
  action: string;
  onConfirm: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        variant="outline"
        {...button}
        ref={opener}
        aria-haspopup="dialog"
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) setIsAsking(true);
        }}
      >
        {children}
      </Button>
      {isAsking ? (
        <ConfirmDialog
          title={title}
          text={text}
          action={action}
          isDestructive
          opener={opener}
          onClose={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            onConfirm();
          }}
        />
      ) : null}
    </>
  );
}
