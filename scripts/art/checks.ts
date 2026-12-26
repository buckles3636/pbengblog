// Turns an untrusted model answer into an art file and checks it against the brief.
import { ART_COLS, ART_ROWS, normalizeFrame, type ArtFile } from "../../shared/ascii-art";
import { MAX_FRAMES, MIN_FRAMES } from "./brief";

type Patch = { row: number; col: number; text: string; accent: boolean };
export type Answer = {
  research: string[];
  concept: string;
  layout: string;
  fps: number;
  base: string;
  frames: { patches: Patch[] }[];
};

const clean = (f: unknown) => normalizeFrame(String(f ?? "").replace(/[^\x20-\x7e\n]/g, " "));

export function toArt(slug: string, raw: Answer, source: ArtFile["source"]): ArtFile {
  // The model output is untrusted: coerce types, clip patches to the grid, then validate.
  const base = clean(raw.base)
    .split("\n")
    .map((line) => [...line]);
  const list = (Array.isArray(raw.frames) ? raw.frames : []).slice(0, MAX_FRAMES);
  const frames: string[] = [];
  const accent: string[] = [];
  for (const f of list) {
    const art = base.map((row) => [...row]);
    const acc = base.map((row) => row.map(() => " "));
    for (const patch of Array.isArray(f?.patches) ? f.patches.slice(0, 60) : []) {
      const row = Math.trunc(Number(patch?.row));
      const col = Math.trunc(Number(patch?.col));
      if (!(row >= 0 && row < ART_ROWS && col >= 0 && col < ART_COLS)) continue;
      const chars = [...String(patch?.text ?? "").replace(/[^\x20-\x7e]/g, " ")].slice(
        0,
        ART_COLS - col,
      );
      chars.forEach((ch, k) => {
        art[row][col + k] = ch;
        acc[row][col + k] = patch?.accent === true && ch !== " " ? ch : " ";
      });
    }
    frames.push(art.map((r) => r.join("")).join("\n"));
    accent.push(acc.map((r) => r.join("")).join("\n"));
  }
  return {
    version: 1,
    slug,
    cols: ART_COLS,
    rows: ART_ROWS,
    fps: Math.min(12, Math.max(6, Math.round(Number(raw.fps) || 10))),
    concept: String(raw.concept ?? "").slice(0, 600),
    source,
    frames,
    accent,
  };
}

// Style checks specific to generated art (on top of shared validateArt/assessArt).
const PART_NUMBER = /\b(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9]{2,}(?:-[A-Z0-9]+)*\b/;

export function styleProblems(art: ArtFile, source: string): string[] {
  const problems: string[] = [];
  const cells = (art.accent ?? []).map((a) => a.replace(/\s/g, "").length);
  if (cells.filter((n) => n > 0).length < art.frames.length * 0.75)
    problems.push("Most frames need an accent on the live element");
  if (Math.max(0, ...cells) > 120)
    problems.push("The accent is too heavy; keep it to the live element (about 5-40 cells)");
  if (new Set(art.accent).size < 3) problems.push("The accent does not move with the animation");
  // Motion: average changed cells between consecutive frames (reviewed scenes: about 20-95).
  const n = art.frames.length;
  const diff = (a: string, b: string) => [...a].reduce((k, ch, i) => k + (ch !== b[i] ? 1 : 0), 0);
  const motion =
    art.frames.reduce((k, f, i) => k + diff(f, art.frames[(i + 1) % n]), 0) / Math.max(1, n);
  if (motion < 20)
    problems.push(
      `The animation barely moves (${motion.toFixed(1)} changed characters per frame on average; aim for 20-90)`,
    );
  if (n < MIN_FRAMES) problems.push(`Use ${MIN_FRAMES}-${MAX_FRAMES} frames`);
  if (
    art.frames.some((f) =>
      f
        .split("\n")
        .slice(0, 4)
        .some((l) => l.slice(0, 11).trim()),
    )
  )
    problems.push("Keep rows 0-3, columns 0-10 blank (the card number badge covers them)");
  const distinct = new Set(art.frames.map((f, i) => f + (art.accent?.[i] ?? ""))).size;
  if (distinct < n * 0.9)
    problems.push(
      `Only ${distinct} of ${n} frames are distinct; every frame should be a new step through the loop`,
    );
  // Part numbers are allowed only when the project's own text names them.
  const known = source.toUpperCase();
  const invented = new Set(
    art.frames
      .flatMap((f) => f.match(/[A-Za-z0-9-]{3,}/g) ?? [])
      .map((w) => w.toUpperCase())
      .filter((w) => PART_NUMBER.test(w) && !known.includes(w)),
  );
  if (invented.size)
    problems.push(
      `Labels name parts or values not in the writeup: ${[...invented].slice(0, 6).join(", ")}`,
    );
  return problems;
}
