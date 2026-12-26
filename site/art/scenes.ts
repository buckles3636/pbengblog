import { Canvas, clamp, TAU, type Scene } from "../../scripts/art/raster";

const SLOTS = 12;
const DISC = { x: 19, y: 28, r: 15, hub: 4 };

/** A slotted disc turns past two gates while their square waves scroll by. */
function encoder(frame: number, frames: number) {
  const cv = new Canvas();
  const turn = frame / frames; // One slot per loop, so the last frame meets the first.
  const angle = (turn * TAU) / SLOTS;
  cv.shade((x, y) => {
    const dx = x - DISC.x;
    const dy = y - DISC.y;
    const r = Math.hypot(dx, dy);
    if (r > DISC.r || r < DISC.hub) return 0;
    const slot = r > 9 && r < 13 && Math.sin((Math.atan2(dy, dx) - angle) * SLOTS) > 0;
    return slot ? 0 : clamp(0.35 + 0.25 * Math.cos(Math.atan2(dy, dx) + 1));
  });
  cv.arc(DISC.x, DISC.y, DISC.r, 0, TAU);
  cv.arc(DISC.x, DISC.y, DISC.hub, 0, TAU);
  cv.put(DISC.x, DISC.y / 2, "+");

  const level = (phase: number) => Math.sin(phase * TAU) > 0;
  const wave = (name: string, row: number, offset: number) => {
    cv.text(38, row - 1, name);
    for (let c = 0; c < 30; c++) {
      const phase = c / 15 + turn + offset;
      const high = level(phase);
      const edge = high !== level(phase - 1 / 15);
      cv.put(41 + c, high ? row - 2 : row, edge ? "+" : "-", c === 29);
      if (edge) cv.put(41 + c, row - 1, "|");
    }
  };
  wave("A", 9, 0);
  wave("B", 15, 0.25);
  const state = `${Number(level(turn + 14 / 15))}${Number(level(turn + 14 / 15 + 0.25))}`;
  cv.text(41, 19, "STATE AB");
  cv.text(51, 19, state, { accent: true });
  cv.text(12, 24, "SLOTTED DISC");
  cv.text(41, 24, "GATES A / B");
  return cv;
}

/** Drawn with `npm run art`, which writes one JSON file per scene here. */
export const scenes: Scene[] = [
  {
    slug: "quadrature-encoder-reader",
    concept: "A slotted encoder disc turning beside the two square waves its light gates produce.",
    frames: 24,
    fps: 10,
    draw: encoder,
  },
];

/** Scenes shown to the optional art generator as style examples, best first. */
export const references = ["quadrature-encoder-reader"];
