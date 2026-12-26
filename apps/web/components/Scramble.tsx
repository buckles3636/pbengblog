"use client";
import { useEffect, useRef } from "react";
import { site } from "../../../site/config";

const GLYPHS = "#%@*+=-:./\\|<>01";
const DURATION_MS = 380;

/** Label that settles from random glyphs while its [data-art-host] is hovered or focused. */
export default function Scramble({ text }: { text: string }) {
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = label.current!;
    const host = el.closest("[data-art-host]");
    if (!host || site.plain) return;
    let frame = 0;
    const run = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      cancelAnimationFrame(frame);
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / DURATION_MS);
        const settled = Math.floor(progress * text.length);
        const random = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        el.textContent = [...text]
          .map((c, i) => (i < settled || c === "/" || c === "-" ? c : random()))
          .join("");
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    host.addEventListener("pointerenter", run);
    host.addEventListener("focusin", run);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointerenter", run);
      host.removeEventListener("focusin", run);
    };
  }, [text]);
  return <span ref={label}>{text}</span>;
}
