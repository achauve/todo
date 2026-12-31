"use client";

import { createContext, useContext } from "react";

/**
 * Opens quick capture, from the element that gets the focus back. `title`
 * starts the todo, unless one is being typed already: that one is not lost.
 */
export type OpenCapture = (opener: HTMLElement | null, title?: string) => void;

export const CaptureContext = createContext<OpenCapture>(() => {});

export const useOpenCapture = () => useContext(CaptureContext);
