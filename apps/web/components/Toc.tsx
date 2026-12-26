"use client";
import { useEffect, useState } from "react";

type Item = { id: string; title: string; level: number };

export default function Toc({ items }: { items: Item[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      () => {
        let current = items[0]?.id;
        for (const el of els) if (el.getBoundingClientRect().top < 140) current = el.id;
        setActive(current);
      },
      { rootMargin: "-80px 0px -60% 0px", threshold: [0, 1] },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  if (items.length < 3) return null;
  const list = (
    <ol>
      {items.map((item, i) => (
        <li key={item.id} className={`toc-l${Math.min(4, item.level)}`}>
          <a href={`#${item.id}`} aria-current={active === item.id ? "location" : undefined}>
            <span className="toc-n" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            {item.title}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <nav className="toc" aria-label="Contents">
      <details className="toc-mobile">
        <summary>Contents · {items.length} sections</summary>
        {list}
      </details>
      <div className="toc-desktop">
        <p className="toc-title">Contents</p>
        {list}
      </div>
    </nav>
  );
}
