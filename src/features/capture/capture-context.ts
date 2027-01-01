"use client";

import { createContext, useContext } from "react";

/** Opens quick capture, from the element that gets the focus back. */
export type OpenCapture = (opener: HTMLElement | null) => void;

export const CaptureContext = createContext<OpenCapture>(() => {});

export const useOpenCapture = () => useContext(CaptureContext);
