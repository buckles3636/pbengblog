import { site } from "../../../site/config";

/** 6, or 06 as on an instrument. */
export const count = (n: number) => (site.plain ? `${n}` : String(n).padStart(2, "0"));

/** Oct 12, 2026, or 2026.10.12. Takes YYYY-MM-DD. */
export const day = (date: string) =>
  site.plain
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      })
    : date.replace(/-/g, ".");
