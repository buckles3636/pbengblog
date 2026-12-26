// The drawing brief for generated art: the answer format, the instructions and the references.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { references } from "../../site/art/scenes";
import { site } from "../../site/config";
import { ART_COLS, ART_ROWS, type ArtFile } from "../../shared/ascii-art";
import { inlineText, type Article, type Block } from "../../shared/content";
import { root } from "../../lib/env";

export const MIN_FRAMES = 20;
export const MAX_FRAMES = 32;
export const reviewedDir = path.join(root, "site/art");

/** Plain text of the writeup, with figure captions, for research and label checks. */
export function text(blocks: Block[], limit = Infinity) {
  const out: string[] = [];
  let length = 0;
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (length > limit) return;
      const parts: string[] = [];
      if (Array.isArray(b.content) || typeof b.content === "string")
        parts.push(inlineText(b.content));
      if (b.props?.caption) parts.push(`[figure: ${String(b.props.caption)}]`);
      for (const part of parts) {
        out.push(part);
        length += part.length + 1;
      }
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);
  const joined = out.join(" ").replace(/\s+/g, " ");
  return Number.isFinite(limit) ? joined.slice(0, limit) : joined;
}

const grid = `Exactly ${ART_ROWS} lines of exactly ${ART_COLS} printable ASCII characters joined by \\n.`;
export const schema = {
  type: "object",
  additionalProperties: false,
  required: ["research", "concept", "layout", "fps", "base", "frames"],
  properties: {
    research: {
      type: "array",
      maxItems: 12,
      items: { type: "string" },
      description:
        "Step 1: the concrete hardware, mechanism, circuit, signal or process, and the component names, exactly as they appear in the writeup.",
    },
    concept: {
      type: "string",
      description: "Step 2: one sentence saying what is drawn and how it moves.",
    },
    layout: {
      type: "string",
      description:
        "Step 3: where the main object, the supporting element and the labels sit on the 72x26 grid, and what moves each frame.",
    },
    fps: { type: "integer", minimum: 6, maximum: 12 },
    base: {
      type: "string",
      description: `Step 4: the static drawing shared by every frame (outlines, panels, labels; moving parts left out or at rest). ${grid}`,
    },
    frames: {
      type: "array",
      minItems: MIN_FRAMES,
      maxItems: MAX_FRAMES,
      description:
        "Step 5: one entry per frame. Each frame is the base with that frame's patches written over it.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["patches"],
        properties: {
          patches: {
            type: "array",
            maxItems: 60,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["row", "col", "text", "accent"],
              properties: {
                row: { type: "integer", minimum: 0, maximum: ART_ROWS - 1 },
                col: { type: "integer", minimum: 0, maximum: ART_COLS - 1 },
                text: {
                  type: "string",
                  description:
                    "Characters written left to right from (row, col), spaces included (they overwrite). One row only.",
                },
                accent: {
                  type: "boolean",
                  description: "Draw this patch's non-space characters in the accent colour.",
                },
              },
            },
          },
        },
      },
    },
  },
};

/** Up to three reviewed scenes other than the project's own, two frames each to show the motion. */
export async function examples(exclude: string) {
  const out: string[] = [];
  for (const slug of references.filter((s) => s !== exclude).slice(0, 3)) {
    try {
      const art = JSON.parse(
        await readFile(path.join(reviewedDir, `${slug}.json`), "utf8"),
      ) as ArtFile;
      const show = (i: number) =>
        `FRAME ${i} OF ${art.frames.length}:\n${art.frames[i]}\nACCENT MASK ${i}:\n${(art.accent?.[i] ?? "").replace(/[^ \n]/g, "#")}`;
      out.push(
        `Concept: ${art.concept} (${art.frames.length} frames at ${art.fps} fps)\n${show(0)}\n${show(Math.floor(art.frames.length / 2))}`,
      );
    } catch {
      // A missing reference only weakens the prompt.
    }
  }
  return out;
}

export function prompt(p: Article, refs: string[]) {
  return [
    `You are making a reviewed-quality animated ASCII scene for a project card and article header on ${new URL(site.url).hostname}, an engineering notebook. The scenes made so far were built by an engineer who computed every frame from geometry; yours must look like it came from the same hand. The style references at the end are those scenes: study how they draw, label, accent and animate.`,
    ``,
    `PROJECT`,
    `Title: ${p.title}`,
    `Summary: ${p.summary}`,
    `Tags: ${(p.tags ?? []).map((t) => t.name).join(", ")}`,
    `Writeup: ${text(p.blocks, 6000) || "(no writeup yet)"}`,
    ``,
    `METHOD (work through these in order; the first three are fields in your answer)`,
    `1. Research: list the concrete hardware, mechanism, circuit, signal or process in the writeup, and the component names that actually appear in it.`,
    `2. Concept: pick ONE recognisable picture of what the project physically is or does, plus at most one supporting element (a scope trace, a numeric readout, a toolpath or top-view inset, a cross-section). Prefer engineering views: cross-section, side or front view, top view of a board; a schematic only when the project is a circuit. Real subject matter, drawn from the writeup, e.g. a stator with phase-lit windings beside a three-phase current scope; a gantry front view synced to a pocketing toolpath inset; a distribution board with current pulses running down each fused channel.`,
    `3. Layout: plan the grid before drawing. Main object on the left ~40 columns, supporting element on the right, short labels on row 0 and rows 23-25, a 1-cell margin. Rows 0-3 x columns 0-10 stay blank (the card's number badge covers them), so start any row-0 label at column 12 or later.`,
    `4. Draw the base: everything that does not move, drawn once. Mixed drawing language. Density fills for solids with the ramp " .:-=+*#%@", slope characters for outlines (- | / \\ _ chosen by slope), boxes (+--+, |) for panels and insets. Cells are twice as tall as wide, so a circle needs twice as many columns as rows; keep circles round and identical between frames. Roughly 20-45% of cells non-space, no solid blobs. Readable at ~330 px wide: at most about three concurrent curves, small features at least two cells wide.`,
    `5. Animate with patches: each frame lists the patches (row, column, text) that draw the moving parts, readouts and cursors for that step over the base; the base itself never changes, so the outline cannot drift. Patches include spaces where they need to erase base characters (e.g. a rotor region redrawn each step). ONE moving idea, shown exactly, as if driven by t = frame/frameCount so the loop is seamless: rotations by whole symmetry steps, sawtooth sweeps (a cursor or tool crossing a plot), phase-shifted pulses travelling along real current or signal paths, a level that fills and resets. Every frame is a distinct step through the loop (no repeated or back-and-forth frames) and differs visibly from the previous one (typically 20-90 changed characters). The supporting element changes in step with the main motion, showing cause and effect: a scope cursor sweeping as the rotor turns, a readout counting up with the angle or progress, a toolpath being traced as the tool cuts, a level filling as charge flows. ${MIN_FRAMES}-${MAX_FRAMES} frames at 6-12 fps.`,
    `6. Labels: short CAPS micro-labels naming only components and processes from the writeup (e.g. "HALL SENSORS A-C", "LINEAR GUIDES", "OUTPUT STAGE"). Part numbers are fine when the writeup names them. Never invent specs, part numbers or values. Readouts may show real numbers derived from the animation itself (e.g. "THETA_E 077", "54%").`,
    `7. Accent: mark a patch accent=true to draw its characters in the accent colour. Accent only what is live: the energised winding, the current pulse, the active die, the tool tip, the cursor. Typically 5-40 cells, moving with the animation.`,
    ``,
    `SELF-REVIEW before answering:`,
    `- Someone who knows the project recognises it without reading the title.`,
    `- Every frame is visibly different, the loop has no jump, and the object's outline stays put.`,
    `- Circles and arcs look round; nothing is clipped at the grid edge; the badge corner is clear.`,
    `- The supporting element (scope, readout, inset) moves in step with the main object.`,
    `- Moving parts never run into static outlines: their travel range is planned inside the space the base leaves for them.`,
    `- The accent is sparse and on the moving element only. Labels and readouts are factual.`,
    ``,
    `GRID: the base is exactly ${ART_ROWS} rows by ${ART_COLS} columns (row 0-${ART_ROWS - 1}, column 0-${ART_COLS - 1}); pad rows with spaces. Printable ASCII only (0x20-0x7E), no tabs. No border around the whole canvas, no terminal window, no Matrix-style rain.`,
    ``,
    refs.length
      ? `STYLE REFERENCES (reviewed scenes from this site, shown as two complete frames each with an accent mask where '#' is the accent; match their drawing language, density, labelling, accent use and motion, not their subjects):\n\n${refs.join("\n\n")}`
      : "",
  ].join("\n");
}
