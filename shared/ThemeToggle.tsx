"use client";
import { useEffect, useState } from "react";

/** The theme in effect: an explicit html[data-theme] choice, else the OS setting. */
export function useDarkTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const theme = document.documentElement.dataset.theme;
      setDark(theme ? theme === "dark" : media.matches);
    };
    sync();
    media.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      media.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, []);
  return dark;
}

export default function ThemeToggle({ storageKey }: { storageKey: string }) {
  const dark = useDarkTheme();
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Without storage the choice lasts until the next page load.
    }
  }
  return (
    <button
      type="button"
      className="theme-button"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title="Toggle theme"
      onClick={toggle}
    >
      <span aria-hidden="true" className="theme-dot" />
    </button>
  );
}
