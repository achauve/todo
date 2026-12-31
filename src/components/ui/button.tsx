import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** The buttons of the design system; for a link that looks like one too. */
export const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors duration-(--motion-fast) disabled:bg-muted disabled:text-muted-foreground motion-reduce:transition-none lg:min-h-8.5 lg:text-sm",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/85",
        outline: "border border-input hover:bg-accent",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/85",
        ghost: "text-muted-foreground hover:bg-accent",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
