import { useEffect, useRef } from "react";

/** Asks before the tab closes or leaves while `unsaved` returns true. */
export function useUnsavedWarning(unsaved: () => boolean) {
  const check = useRef(unsaved);
  check.current = unsaved;
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!check.current()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
}
