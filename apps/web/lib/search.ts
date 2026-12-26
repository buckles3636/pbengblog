import type { SearchEntry } from "./projects";

export type Hit = { href: string; title: string; kind: string; context: string; score: number };
const MAX_HITS = 14;

/** The text around the first match, or the summary when the title already explains the hit. */
function contextOf(entry: SearchEntry, term: string) {
  const at = entry.text.toLowerCase().indexOf(term);
  if (at < 0 || entry.title.toLowerCase().includes(term)) return entry.summary;
  const excerpt = entry.text.slice(Math.max(0, at - 60), at + 110).trim();
  return `${at > 60 ? "…" : ""}${excerpt}…`;
}

/** Entries that match every term, best first, with their matching sections. */
export function search(entries: SearchEntry[], query: string): Hit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits = entries.flatMap((entry): Hit[] => {
    const title = entry.title.toLowerCase();
    const fields: [string, number][] = [
      [title, 8],
      [entry.tags.join(" ").toLowerCase(), 4],
      [entry.summary.toLowerCase(), 3],
      [entry.text.toLowerCase(), 1],
    ];
    const headings = entry.headings.map((h) => ({ ...h, text: h.title.toLowerCase() }));
    const scores = terms.map((term) =>
      fields.reduce((sum, [text, weight]) => sum + (text.includes(term) ? weight : 0), 0),
    );
    if (terms.some((term, i) => !scores[i] && !headings.some((h) => h.text.includes(term))))
      return [];
    const score = scores.reduce((a, b) => a + b, 0);
    const sections = headings.filter(
      (h) =>
        terms.some((term) => h.text.includes(term)) &&
        terms.every((term) => h.text.includes(term) || title.includes(term)),
    );
    return [
      {
        href: `/${entry.slug}`,
        title: entry.title,
        kind: entry.kind,
        context: contextOf(entry, terms[0]),
        score: score + 1,
      },
      ...sections.map((h) => ({
        href: `/${entry.slug}#${h.id}`,
        title: h.title,
        kind: `Section · ${entry.title}`,
        context: "",
        score: score * 0.6 + 2,
      })),
    ];
  });
  return hits.sort((a, b) => b.score - a.score).slice(0, MAX_HITS);
}
