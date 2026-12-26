import { readFileSync } from "node:fs";
import path from "node:path";
import { root } from "../../lib/env";

const theme = readFileSync(path.join(root, "site/theme.css"), "utf8");
const brand = /--brand:\s*([^;]+);/.exec(theme)![1];
/** The skin's `--brand` with another lightness and a share of its strength. */
const shade = (lightness: number, strength: number, opacity = 1) =>
  `oklch(from ${brand} ${lightness} calc(c * ${strength}) h / ${opacity})`;

/** Colours of the demo's drawings. They lie on the page itself, so each must show on light and dark paper. */
export const colors = {
  ink: shade(0.273, 0.38),
  body: "#ffffff", // housings
  metal: shade(0.832, 0.25), // plates and rails
  deep: shade(0.596, 0.46), // the darkest solid part
  hue: shade(0.562, 0.98), // the part that does the work
  tint: shade(0.838, 0.39), // glass, light and heat
  mid: shade(0.61, 0.32), // words and axes: large and bold, so 3:1 on both papers is enough
  grid: shade(0.61, 0.32, 0.33),
  // The clip brings its own paper, the blueprint behind code and ASCII scenes
  screen: shade(0.394, 0.67),
  screenInk: shade(0.959, 0.09),
  screenGrid: shade(0.52, 0.64),
};
export type Colors = typeof colors;
