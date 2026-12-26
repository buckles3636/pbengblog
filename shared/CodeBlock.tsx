"use client";
import { useEffect, useRef, useState } from "react";

/** Code block that becomes keyboard-scrollable when its content overflows. */
export default function CodeBlock({ code, language }: { code: string; language?: string }) {
  const ref = useRef<HTMLPreElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [code]);

  const label = language ? `${language} code` : "Code";
  return (
    <div className="code-block">
      {language ? <span className="code-lang">{language}</span> : null}
      <pre
        ref={ref}
        tabIndex={scrolls ? 0 : undefined}
        role={scrolls ? "region" : undefined}
        aria-label={scrolls ? label : undefined}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
