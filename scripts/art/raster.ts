// Character raster used to author the site's ASCII project artwork.
// World units: one column is 1 unit wide and one row is 2 units tall, which
// matches a monospace cell rendered at line-height 1.2 (0.6em x 1.2em).
import { ART_COLS as COLS, ART_ROWS as ROWS } from "../../shared/ascii-art";

export { COLS, ROWS };

const RAMP = " .:-=+*#%@";

export class Canvas {
  readonly chars: string[];
  readonly accent: boolean[];
  constructor(
    readonly cols = COLS,
    readonly rows = ROWS,
  ) {
    this.chars = new Array(cols * rows).fill(" ");
    this.accent = new Array(cols * rows).fill(false);
  }
  put(col: number, row: number, ch: string, accent = false) {
    col = Math.round(col);
    row = Math.round(row);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    if (ch.length !== 1) throw new Error("put expects one character");
    const i = row * this.cols + col;
    this.chars[i] = ch;
    this.accent[i] = accent;
  }
  get(col: number, row: number) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return " ";
    return this.chars[row * this.cols + col];
  }
  /** Fill using an intensity field sampled 2x4 per cell (world coordinates). */
  shade(
    f: (x: number, y: number) => number,
    opts: { accent?: boolean; ramp?: string; min?: number } = {},
  ) {
    const ramp = opts.ramp ?? RAMP;
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        let sum = 0;
        for (let sy = 0; sy < 4; sy++)
          for (let sx = 0; sx < 2; sx++)
            sum += Math.max(0, Math.min(1, f(c + 0.25 + sx * 0.5, r * 2 + 0.25 + sy * 0.5)));
        const v = sum / 8;
        if (v <= (opts.min ?? 0.06)) continue;
        const ch = ramp[Math.min(ramp.length - 1, Math.max(1, Math.round(v * (ramp.length - 1))))];
        this.put(c, r, ch, opts.accent);
      }
  }
  /** Fill a region with a single character where coverage passes a threshold. */
  fill(
    inside: (x: number, y: number) => boolean,
    ch: string | ((c: number, r: number) => string),
    opts: { accent?: boolean; threshold?: number } = {},
  ) {
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        let n = 0;
        for (let sy = 0; sy < 4; sy++)
          for (let sx = 0; sx < 2; sx++)
            if (inside(c + 0.25 + sx * 0.5, r * 2 + 0.25 + sy * 0.5)) n++;
        if (n / 8 >= (opts.threshold ?? 0.5)) {
          const glyph = typeof ch === "string" ? ch : ch(c, r);
          if (glyph !== " ") this.put(c, r, glyph, opts.accent);
        }
      }
  }
  /** Stroke a polyline in world coordinates using slope-aware characters. */
  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    opts: { accent?: boolean; ch?: string } = {},
  ) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const ch = opts.ch ?? slopeChar(dx, dy);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy) / 2) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.put(Math.floor(x0 + dx * t), Math.floor((y0 + dy * t) / 2), ch, opts.accent);
    }
  }
  poly(points: [number, number][], opts: { accent?: boolean; ch?: string; closed?: boolean } = {}) {
    for (let i = 0; i < points.length - (opts.closed ? 0 : 1); i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      this.line(a[0], a[1], b[0], b[1], opts);
    }
  }
  /** Circle or arc outline with tangent-aware characters (world units). */
  arc(
    cx: number,
    cy: number,
    r: number,
    a0 = 0,
    a1 = Math.PI * 2,
    opts: { accent?: boolean; ch?: string } = {},
  ) {
    const steps = Math.ceil(Math.abs(a1 - a0) * r * 2);
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      const ch = opts.ch ?? slopeChar(-Math.sin(a), Math.cos(a));
      this.put(
        Math.floor(cx + Math.cos(a) * r),
        Math.floor((cy + Math.sin(a) * r) / 2),
        ch,
        opts.accent,
      );
    }
  }
  /** Rectangle outline in cell coordinates. */
  box(
    c0: number,
    r0: number,
    c1: number,
    r1: number,
    opts: { accent?: boolean; corner?: string } = {},
  ) {
    const k = opts.corner ?? "+";
    for (let c = c0 + 1; c < c1; c++) {
      this.put(c, r0, "-", opts.accent);
      this.put(c, r1, "-", opts.accent);
    }
    for (let r = r0 + 1; r < r1; r++) {
      this.put(c0, r, "|", opts.accent);
      this.put(c1, r, "|", opts.accent);
    }
    for (const [c, r] of [
      [c0, r0],
      [c1, r0],
      [c0, r1],
      [c1, r1],
    ])
      this.put(c, r, k, opts.accent);
  }
  clearRect(c0: number, r0: number, c1: number, r1: number) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.put(c, r, " ");
  }
  text(col: number, row: number, s: string, opts: { accent?: boolean } = {}) {
    for (let i = 0; i < s.length; i++)
      if (s[i] !== "\u0000") this.put(col + i, row, s[i], opts.accent);
  }
  frame(): { text: string; accent: string } {
    const lines: string[] = [];
    const acc: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      let t = "";
      let a = "";
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        t += this.chars[i];
        a += this.accent[i] && this.chars[i] !== " " ? this.chars[i] : " ";
      }
      lines.push(t);
      acc.push(a);
    }
    return { text: lines.join("\n"), accent: acc.join("\n") };
  }
}

export type Scene = {
  slug: string;
  concept: string;
  frames: number;
  fps: number;
  draw: (frame: number, frames: number) => Canvas;
};

export function slopeChar(dx: number, dy: number) {
  // Convert world slope to visual angle (world y already has 2 units per row).
  const a = Math.atan2(dy, dx);
  let deg = ((a * 180) / Math.PI + 360) % 180;
  if (deg < 22.5 || deg >= 157.5) return "-";
  if (deg < 67.5) return "\\";
  if (deg < 112.5) return "|";
  return "/";
}

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => t * t * (3 - 2 * t);
