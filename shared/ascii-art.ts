// Shared format, validation and fallback for project ASCII artwork.
// Artwork is plain text only; it is never interpreted as HTML or code.
export const ART_COLS = 72;
export const ART_ROWS = 26;
export const MAX_FRAMES = 48;

export type ArtFile = {
  version: 1;
  slug: string;
  cols: number;
  rows: number;
  fps: number;
  concept: string;
  source: "handmade" | "procedural" | `openai:${string}`;
  frames: string[];
  /** Same shape as frames; non-space characters are drawn in the accent colour. */
  accent?: string[];
};

const PRINTABLE = /^[\x20-\x7e]*$/;

export function validateArt(art: unknown): string[] {
  const problems: string[] = [];
  if (!art || typeof art !== "object") return ["Artwork must be an object"];
  const a = art as Partial<ArtFile>;
  if (a.version !== 1) problems.push("Unsupported version");
  if (typeof a.slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,159}$/.test(a.slug))
    problems.push("Invalid slug");
  if (a.cols !== ART_COLS || a.rows !== ART_ROWS)
    problems.push(`Grid must be ${ART_COLS}x${ART_ROWS}`);
  if (typeof a.fps !== "number" || a.fps < 2 || a.fps > 15) problems.push("fps must be 2-15");
  if (typeof a.concept !== "string" || a.concept.length > 600) problems.push("Invalid concept");
  if (!Array.isArray(a.frames) || a.frames.length < 1 || a.frames.length > MAX_FRAMES) {
    problems.push(`Need 1-${MAX_FRAMES} frames`);
    return problems;
  }
  const check = (list: unknown[], label: string) =>
    list.forEach((f, i) => {
      if (typeof f !== "string") return problems.push(`${label} ${i} is not text`);
      const lines = f.split("\n");
      if (lines.length !== ART_ROWS) problems.push(`${label} ${i} has ${lines.length} rows`);
      if (lines.some((l) => l.length !== ART_COLS))
        problems.push(`${label} ${i} has a row that is not ${ART_COLS} wide`);
      if (!PRINTABLE.test(f.replace(/\n/g, "")))
        problems.push(`${label} ${i} contains non-printable or non-ASCII characters`);
    });
  check(a.frames, "Frame");
  if (a.accent !== undefined) {
    if (!Array.isArray(a.accent) || a.accent.length !== a.frames.length)
      problems.push("Accent layers must match frames");
    else check(a.accent, "Accent");
  }
  return problems;
}

/** Content checks for generated art: reject blank, noisy or static results. */
export function assessArt(art: ArtFile): string[] {
  const problems: string[] = [];
  const ink = (f: string) => f.replace(/[\s]/g, "").length / (ART_COLS * ART_ROWS);
  const coverage = art.frames.map(ink);
  if (Math.min(...coverage) < 0.08) problems.push("A frame is nearly empty (under 8% ink)");
  if (Math.max(...coverage) > 0.7)
    problems.push("A frame is too dense (over 70% ink) to read as an illustration");
  if (new Set(art.frames).size < Math.min(3, art.frames.length))
    problems.push("Frames barely change; the animation is static");
  if (art.frames.length < 8) problems.push("Fewer than 8 frames");
  const chars = new Set(art.frames.join("").replace(/\s/g, ""));
  if (chars.size < 6) problems.push("Too few distinct characters for shading and detail");
  return problems;
}

/** Pad or trim a frame to the grid. Used only to normalise generated output before validation. */
export function normaliseFrame(text: string): string {
  const lines = text.replace(/\r/g, "").replace(/\t/g, "  ").split("\n");
  while (lines.length && !lines[lines.length - 1].trim() && lines.length > ART_ROWS) lines.pop();
  const rows = lines.slice(0, ART_ROWS);
  while (rows.length < ART_ROWS) rows.push("");
  return rows.map((l) => l.slice(0, ART_COLS).padEnd(ART_COLS, " ")).join("\n");
}

// 3x5 dot-matrix glyphs for the fallback title plate.
const GLYPHS: Record<string, string> = {
  A: "010101111101101",
  B: "110101110101110",
  C: "011100100100011",
  D: "110101101101110",
  E: "111100110100111",
  F: "111100110100100",
  G: "011100101101011",
  H: "101101111101101",
  I: "111010010010111",
  J: "001001001101010",
  K: "101101110101101",
  L: "100100100100111",
  M: "101111111101101",
  N: "110101101101101",
  O: "010101101101010",
  P: "110101110100100",
  Q: "010101101110011",
  R: "110101110101101",
  S: "011100010001110",
  T: "111010010010010",
  U: "101101101101111",
  V: "101101101101010",
  W: "101101111111101",
  X: "101101010101101",
  Y: "101101010010010",
  Z: "111001010100111",
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "110001010100111",
  "3": "110001010001110",
  "4": "101101111001001",
  "5": "111100110001110",
  "6": "011100111101111",
  "7": "111001010010010",
  "8": "111101111101111",
  "9": "111101111001110",
  "-": "000000111000000",
};

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Deterministic fallback used until a project has reviewed or generated art:
 * the leading words of the title as dot-matrix lettering over a scanning
 * signal trace whose shape is seeded by the slug.
 */
export function fallbackArt(slug: string, title: string): ArtFile {
  const words = title
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last + " " + w).length <= 16)
      lines[lines.length - 1] = last + " " + w;
    else if (lines.length < 2) lines.push(w.slice(0, 16));
  }
  const seed = hash(slug);
  const n = 16;
  const frames: string[] = [];
  const accent: string[] = [];
  for (let i = 0; i < n; i++) {
    const g = Array.from({ length: ART_ROWS }, () => Array(ART_COLS).fill(" "));
    const a = Array.from({ length: ART_ROWS }, () => Array(ART_COLS).fill(" "));
    for (let r = 1; r < ART_ROWS; r += 2) for (let c = 1; c < ART_COLS; c += 3) g[r][c] = ".";
    lines.forEach((line, li) => {
      let x = 3;
      for (const ch of line) {
        const glyph = GLYPHS[ch];
        if (glyph)
          for (let r = 0; r < 5; r++)
            for (let c = 0; c < 3; c++)
              if (glyph[r * 3 + c] === "1" && x + c < ART_COLS) g[3 + li * 7 + r][x + c] = "@";
        x += 4;
      }
    });
    const f1 = 1 + (seed % 3);
    const f2 = 2 + ((seed >> 3) % 4);
    const ph = (seed % 100) / 15;
    for (let c = 0; c < ART_COLS; c++) {
      const th = (c / ART_COLS) * Math.PI * 2;
      const v =
        0.6 * Math.sin(f1 * th + ph + (i / n) * Math.PI * 2) +
        0.4 * Math.sin(f2 * th - (i / n) * Math.PI * 4);
      const r = Math.round(20 + v * 3.4);
      g[r][c] = "*";
    }
    const scan = Math.floor((i / n) * ART_COLS);
    for (let r = 17; r < ART_ROWS; r++)
      if (g[r][scan] === " " || g[r][scan] === ".") g[r][scan] = ":";
    a[
      Math.round(
        20 +
          3.4 *
            (0.6 * Math.sin(f1 * (scan / ART_COLS) * Math.PI * 2 + ph + (i / n) * Math.PI * 2) +
              0.4 * Math.sin(f2 * (scan / ART_COLS) * Math.PI * 2 - (i / n) * Math.PI * 4)),
      )
    ][scan] = "o";
    frames.push(g.map((r) => r.join("")).join("\n"));
    accent.push(a.map((r) => r.join("")).join("\n"));
  }
  return {
    version: 1,
    slug,
    cols: ART_COLS,
    rows: ART_ROWS,
    fps: 8,
    concept: "Fallback title plate",
    source: "procedural",
    frames,
    accent,
  };
}
