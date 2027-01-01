"use client";

import { Plus } from "lucide-react";

import { Kbd } from "@/components/kbd";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useOpenCapture } from "./capture-context";

/** « Ajouter un todo » above the tabs of the iPhone, or in the sidebar. */
export function AddButton({ place }: { place: "tabs" | "sidebar" }) {
  const openCapture = useOpenCapture();
  const isInSidebar = place === "sidebar";
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts="n"
      onClick={(event) => openCapture(event.currentTarget)}
      className={
        isInSidebar
          ? cn(
              buttonVariants(),
              "w-full flex-none justify-start px-2 lg:min-h-8.5",
            )
          : "mx-3 mt-2 flex h-11 w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-md border border-input px-3 text-muted-foreground"
      }
    >
      <Plus
        aria-hidden="true"
        className={cn(
          "flex-none stroke-[1.75]",
          isInSidebar ? "size-4" : "size-5 text-foreground",
        )}
      />
      Ajouter un todo
      {isInSidebar ? (
        <Kbd
          aria-hidden="true"
          className="ml-auto border-transparent bg-primary-foreground/16 text-inherit"
        >
          N
        </Kbd>
      ) : null}
    </button>
  );
}
