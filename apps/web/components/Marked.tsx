const escape = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text with every occurrence of the terms in <mark>. */
export default function Marked({ text, terms }: { text: string; terms: string[] }) {
  const found = terms.filter(Boolean).map(escape);
  if (!found.length) return text;
  // Split on a capturing group: the matches are the odd parts.
  return text
    .split(new RegExp(`(${found.join("|")})`, "gi"))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
