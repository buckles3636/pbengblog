"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Places a page's own buttons in the shared header. */
export default function SessionActions({ children }: { children: ReactNode }) {
  const [header, setHeader] = useState<HTMLElement | null>(null);
  useEffect(() => setHeader(document.getElementById("editor-session-actions")), []);
  return header && createPortal(children, header);
}
