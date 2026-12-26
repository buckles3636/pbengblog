"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { SearchEntry } from "../lib/projects";
import { search } from "../lib/search";
import Marked from "./Marked";

let index: Promise<SearchEntry[]> | undefined;
/** The index loads on first use and is kept for the page. */
const loadIndex = () =>
  (index ??= fetch("/search-index.json")
    .then((response) => (response.ok ? response.json() : []))
    .catch(() => []));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

/** Search button and dialog. Opens with /, Ctrl-K or Cmd-K. */
export default function SiteSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [active, setActive] = useState(0);

  function open() {
    if (!dialog.current?.open) dialog.current?.showModal();
    input.current?.select();
    void loadIndex().then(setEntries);
  }
  const close = () => dialog.current?.close();
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const shortcut = event.key === "k" && (event.metaKey || event.ctrlKey);
      if (!shortcut && !(event.key === "/" && !isTyping(event.target))) return;
      event.preventDefault();
      open();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const hits = entries ? search(entries, query) : [];
  const terms = query.split(/\s+/);
  useEffect(() => {
    if (dialog.current?.open && hits[active]) {
      document.getElementById(`hit-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [active, hits.length]);
  function follow(event: FormEvent) {
    const hit = hits[active];
    if (!hit) return;
    event.preventDefault();
    close();
    location.href = hit.href;
  }
  function move(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.max(0, Math.min(hits.length - 1, i + step)));
  }
  let status = "Type to search every project and article.";
  if (!entries) status = "Loading index…";
  else if (query) status = `${hits.length} result${hits.length === 1 ? "" : "s"}`;

  return (
    <>
      <button type="button" className="search-button" onClick={open} aria-haspopup="dialog">
        <span>Search</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="search-dialog"
        aria-label="Search projects and articles"
        onClick={(event) => event.target === dialog.current && close()}
      >
        <form method="dialog" role="search" onSubmit={follow}>
          <input
            ref={input}
            type="search"
            role="combobox"
            autoComplete="off"
            aria-label="Search"
            aria-autocomplete="list"
            aria-expanded={hits.length > 0}
            placeholder="Search projects, sections and text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={move}
            aria-controls="search-results"
            aria-activedescendant={hits[active] ? `hit-${active}` : undefined}
          />
          <button type="button" className="close-button" onClick={close}>
            Esc
          </button>
        </form>
        <ul id="search-results" className="search-results" role="listbox" aria-label="Results">
          {hits.map((hit, i) => (
            <li key={hit.href} role="none">
              <a
                href={hit.href}
                id={`hit-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={(event) => {
                  if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0)
                    close();
                }}
              >
                <span className="hit-kind">{hit.kind}</span>
                <span className="hit-title">
                  <Marked text={hit.title} terms={terms} />
                </span>
                {hit.context && (
                  <span className="hit-context">
                    <Marked text={hit.context} terms={terms} />
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
        <p className="search-status" role="status">
          {status}
        </p>
      </dialog>
    </>
  );
}
