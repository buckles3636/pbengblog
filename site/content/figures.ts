// Draws the demo's covers, charts and slider clip into site/public/media.
// Usage: npx tsx site/content/figures.ts
// The clip needs an encoder that is not a dependency: npm install --no-save h264-mp4-encoder
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { root } from "../../lib/env";
import { colors } from "./colors";
import { COVER, covers } from "./covers";

const { ink: INK, body: BODY, metal: METAL, deep: DEEP, hue: HUE, tint: TINT, mid: MID } = colors;
const { grid: GRID, screen: SCREEN, screenInk: SCREEN_INK, screenGrid: SCREEN_GRID } = colors;
const media = (name: string) => path.join(root, "site/public/media", name);

type Point = [number, number];
type Style = { size?: number; weight?: number; fill?: string; anchor?: string };

const text = (x: number, y: number, value: string, style: Style = {}) =>
  `<text x="${x}" y="${y}" font-size="${style.size ?? 19}" font-weight="${style.weight ?? 700}"
    fill="${style.fill ?? MID}" text-anchor="${style.anchor ?? "start"}">${value}</text>`;
const line = (points: Point[], stroke = INK, width = 2.5, extra = "") =>
  `<polyline points="${points.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")}" fill="none"
    stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const segment = (x1: number, y1: number, x2: number, y2: number, stroke = INK, width = 2.5) =>
  line(
    [
      [x1, y1],
      [x2, y2],
    ],
    stroke,
    width,
  );
const dot = ([x, y]: Point, r = 4.5, fill = INK) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
/** A drawn box with text in it, as on the page. */
const boxed = (x: number, y: number, width: number, value: string) =>
  `<rect x="${x}" y="${y - 20}" width="${width}" height="28" rx="4" fill="${TINT}" stroke="${HUE}"
    stroke-width="2"/>${text(x + width / 2, y, value, { fill: INK, anchor: "middle" })}`;

type Axis = { from: number; to: number; ticks: number[]; label: string };

/** Axes of a chart and the function that places a point in it. */
function chart(width: number, height: number, x: Axis, y: Axis) {
  const box = { left: 64, right: width - 32, top: 52, bottom: height - 60 };
  const at = (px: number, py: number): Point => [
    box.left + ((px - x.from) / (x.to - x.from)) * (box.right - box.left),
    box.bottom - ((py - y.from) / (y.to - y.from)) * (box.bottom - box.top),
  ];
  const grid = y.ticks.map((t) => {
    const [left, row] = at(x.from, t);
    return (
      segment(left, row, box.right, row, GRID, 1.5) +
      text(left - 12, row + 5, `${t}`.replace("-", "−"), { anchor: "end" })
    );
  });
  const bottom = x.ticks.map((t) =>
    text(at(t, y.from)[0], box.bottom + 25, `${t}`, { anchor: "middle" }),
  );
  const labels =
    text(box.left - 36, 26, y.label) + text(box.right, height - 8, x.label, { anchor: "end" });
  return { at, axes: grid.join("") + bottom.join("") + labels };
}

const range = (from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

/** The torque sensor's cover without its feet: what the motor turns against. */
function loadPath() {
  const outline = `stroke="${INK}" stroke-width="5" stroke-linejoin="round"`;
  const disc = (r: number, fill: string) =>
    `<circle cx="236" cy="190" r="${r}" fill="${fill}" ${outline}/>`;
  const box = (x: number, y: number, w: number, h: number, fill: string) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" ${outline}/>`;
  const arrow = (from: Point, to: Point) => {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const wing = (turn: number): Point => [
      to[0] - 18 * Math.cos(angle + turn),
      to[1] - 18 * Math.sin(angle + turn),
    ];
    return line([from, to], HUE, 6) + line([wing(0.6), to, wing(-0.6)], HUE, 6);
  };
  const turn = range(-2.5, -0.8, 40).map((a): Point => [
    236 + 128 * Math.cos(a),
    190 + 128 * Math.sin(a),
  ]);
  return (
    `<path d="M160 344l34-150h84l34 150z" fill="${METAL}" ${outline}/>` +
    box(236, 174, 300, 32, DEEP) +
    disc(104, HUE) +
    disc(62, BODY) +
    disc(22, METAL) +
    dot([236, 190], 6) +
    box(496, 156, 40, 76, BODY) +
    box(450, 232, 132, 54, TINT) +
    box(472, 286, 88, 58, METAL) +
    box(60, 344, 560, 26, BODY) +
    line(turn, HUE, 6) +
    arrow(turn.at(-3)!, turn.at(-1)!) +
    arrow([516, 84], [516, 144]) +
    line(
      [
        [236, 40],
        [236, 24],
      ],
      MID,
      2.5,
    ) +
    line(
      [
        [516, 40],
        [516, 24],
      ],
      MID,
      2.5,
    ) +
    line(
      [
        [236, 32],
        [516, 32],
      ],
      MID,
      2.5,
    ) +
    text(376, 22, "50 mm", { anchor: "middle" }) +
    text(112, 88, "τ", { size: 30, anchor: "end" }) +
    text(542, 122, "F", { size: 26 }) +
    text(516, 266, "load cell", { size: 20, fill: INK, anchor: "middle" })
  );
}

/** Reading error of the torque sensor in mN·m, torque going up and coming back down. */
function calibration() {
  const { at, axes } = chart(
    680,
    400,
    { from: 0, to: 2, ticks: [0, 0.5, 1, 1.5, 2], label: "Applied torque, N·m" },
    { from: -8, to: 4, ticks: [-8, -4, 0, 4], label: "Error, mN·m" },
  );
  const up = [
    [0, 0],
    [0.098, 1],
    [0.491, 1],
    [0.981, -2],
    [1.472, -4.4],
    [1.962, -7],
  ].map(([a, b]) => at(a, b));
  const down = [
    [1.962, -7],
    [1.472, -3],
    [0.981, 0.2],
    [0.491, 2.6],
    [0.098, 2],
    [0, 0.8],
  ].map(([a, b]) => at(a, b));
  const [x, y] = at(1.962, -7);
  return (
    axes +
    line(down, MID, 2.5, 'stroke-dasharray="2 7"') +
    line(up, HUE, 5) +
    down.map((p) => dot(p, 5, MID)).join("") +
    up.map((p) => dot(p, 7, HUE)).join("") +
    text(...at(0.5, -3.4), "loading", { fill: HUE }) +
    text(...at(1.0, 1.1), "unloading") +
    boxed(x - 104, y + 8, 88, "−7 mN·m")
  );
}

const PROFILE = { from: 0, to: 330, ticks: [0, 60, 120, 180, 240, 300], label: "Seconds" };
const PLATE = {
  from: 0,
  to: 250,
  ticks: [0, 50, 100, 150, 200, 250],
  label: "Plate temperature, °C",
};

/** Solder profile: the target and a plate that follows it with a small lag. */
function reflowCurves(at: (x: number, y: number) => Point) {
  const target: Point[] = [
    [0, 25],
    [104, 150],
    [184, 175],
    [244, 235],
    [264, 235],
    [330, 80],
  ];
  const wanted = (t: number) => {
    const i = Math.max(
      1,
      target.findIndex(([at]) => at >= t),
    );
    const [[t0, a], [t1, b]] = [target[i - 1], target[i]];
    return a + ((b - a) * (t - t0)) / (t1 - t0);
  };
  const measured = range(0, 330, 165).map((t): Point => {
    const lag = 4 * Math.exp(-(((t - 114) / 13) ** 2)) - 3 * Math.exp(-(((t - 10) / 14) ** 2));
    const late = t > 264 ? 5 * (1 - Math.exp((264 - t) / 12)) : 0;
    return at(t, wanted(t) + lag + late);
  });
  return { target: target.map(([a, b]) => at(a, b)), measured };
}

function reflow() {
  const { at, axes } = chart(680, 400, PROFILE, PLATE);
  const { target, measured } = reflowCurves(at);
  const band = (from: number, to: number, name: string) =>
    text((at(from, 0)[0] + at(to, 0)[0]) / 2, at(0, 8)[1], name, { anchor: "middle" });
  return (
    axes +
    [104, 184, 264].map((t) => segment(...at(t, 0), ...at(t, 250), GRID, 1.5)).join("") +
    band(0, 104, "Preheat") +
    band(104, 184, "Soak") +
    band(184, 264, "Reflow") +
    band(264, 330, "Cool") +
    line(target, MID, 2.5, 'stroke-dasharray="2 7"') +
    line(measured, HUE, 5) +
    boxed(at(112, 0)[0] - 28, at(0, 178)[1], 56, "4 °C")
  );
}

/** Step response of the thermal chamber: 2.1 °C over, settled after 22 minutes. */
function thermal() {
  const { at, axes } = chart(
    680,
    400,
    { from: 0, to: 40, ticks: [0, 10, 20, 30, 40], label: "Minutes" },
    { from: 20, to: 80, ticks: [20, 40, 60, 80], label: "Air temperature, °C" },
  );
  const temperature = (t: number) => {
    const rise = 70 - 45 * Math.exp(-((t / 6.4) ** 1.5));
    return rise + 3 * Math.exp(-(((t - 16) / 3.4) ** 2));
  };
  const curve = range(0, 40, 160).map((t) => at(t, temperature(t)));
  return (
    axes +
    line([at(0, 70), at(40, 70)], MID, 2, 'stroke-dasharray="2 7"') +
    line(curve, HUE, 5) +
    boxed(at(16, 0)[0] - 38, at(0, 75.5)[1], 76, "+2.1 °C")
  );
}

const MOVE = { distance: 300, time: 4, ramp: 1, pause: 0.5 };
const CRUISE = MOVE.distance / (MOVE.time - MOVE.ramp);

/** Position in mm and speed in mm/s, t seconds into one move. */
function motion(t: number): [number, number] {
  const { distance, time, ramp } = MOVE;
  if (t <= 0) return [0, 0];
  if (t >= time) return [distance, 0];
  if (t < ramp) return [(CRUISE * t * t) / (2 * ramp), (CRUISE * t) / ramp];
  if (t > time - ramp) {
    const [rest, speed] = motion(time - t);
    return [distance - rest, speed];
  }
  return [CRUISE * (t - ramp / 2), CRUISE];
}

/** One frame of the clip: the camera on its rail above, its speed below. */
function slider(seconds: number) {
  const half = MOVE.time + MOVE.pause;
  const back = seconds >= half;
  const t = seconds % half;
  const [travelled, speed] = motion(t);
  const position = back ? MOVE.distance - travelled : travelled;
  const x = 152 + (position / MOVE.distance) * 400;
  const at = (s: number, v: number): Point => [76 + (s / (2 * half)) * 572, 324 - v * 0.42];
  const profile = (until: number) =>
    range(0, until, 180).map((s) => at(s, (s < half ? 1 : -1) * motion(s % half)[1]));
  const now = at(seconds, (back ? -1 : 1) * speed);
  const outline = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
  const box = (left: number, top: number, w: number, h: number, fill: string, r = 6) =>
    `<rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${outline}/>`;
  const disc = (cx: number, cy: number, r: number, fill: string) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${outline}/>`;
  const pulley = (cx: number) => {
    const angle = position / 6.4;
    return (
      disc(cx, 168, 11, BODY) +
      segment(cx, 168, cx + 8 * Math.cos(angle), 168 + 8 * Math.sin(angle), INK, 3)
    );
  };
  return (
    '<g transform="translate(0 8)">' +
    box(64, 176, 46, 42, DEEP) +
    box(594, 176, 46, 42, DEEP) +
    box(44, 150, 616, 36, METAL, 8) +
    segment(76, 168, 628, 168, INK, 12) +
    segment(76, 168, 628, 168, BODY, 5) +
    pulley(76) +
    pulley(628) +
    box(x - 72, 126, 144, 38, HUE, 8) +
    dot([x - 54, 146], 4) +
    dot([x + 54, 146], 4) +
    box(x - 20, 108, 40, 20, METAL, 3) +
    `<path d="M${x - 36} 26l10-16h50l10 16z" fill="${METAL}" ${outline}/>` +
    box(x - 82, 24, 164, 86, BODY, 12) +
    disc(x + 4, 67, 34, DEEP) +
    disc(x + 4, 67, 22, TINT) +
    dot([x + 4, 67], 10) +
    dot([x - 3, 59], 4, BODY) +
    dot([x + 64, 42], 5, HUE) +
    text(76, 258, "Speed, mm/s", { fill: SCREEN_INK }) +
    text(648, 258, `${Math.round(position)} mm`, { fill: SCREEN_INK, anchor: "end" }) +
    [100, 0, -100]
      .map(
        (v) =>
          line([at(0, v), at(2 * half, v)], SCREEN_GRID, 1.5) +
          text(64, at(0, v)[1] + 6, `${v}`.replace("-", "−"), { fill: SCREEN_INK, anchor: "end" }),
      )
      .join("") +
    line(profile(2 * half), SCREEN_GRID, 3) +
    line(profile(Math.max(seconds, 0.01)), TINT, 4) +
    dot(now, 7, BODY) +
    "</g>"
  );
}

const font = await readFile(
  path.join(
    root,
    "node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2",
  ),
  "base64",
);
const browser = await chromium.launch();

async function open(width: number, height: number, scale: number, paper = "none") {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<style>
    @font-face { font-family: Figure; src: url(data:font/woff2;base64,${font}); font-weight: 200 800; }
    body { margin: 0; background: ${paper}; font-family: Figure; }
    svg { display: block; }
  </style><svg width="${width}" height="${height}">${text(0, 0, "load")}</svg>`);
  await page.evaluate(() => document.fonts.ready);
  return async (body: string) => {
    await page.locator("svg").evaluate((svg, html) => void (svg.innerHTML = html), body);
    return page.screenshot({ omitBackground: paper === "none" });
  };
}

const figures: [string, number, number, string][] = [
  ...Object.entries(covers(colors)).map(([name, body]): [string, number, number, string] => [
    `${name}.webp`,
    COVER.width,
    COVER.height,
    body,
  ]),
  ["torque-load-path.webp", 680, 380, loadPath()],
  ["torque-calibration.webp", 680, 400, calibration()],
  ["thermal-step.webp", 680, 400, thermal()],
  ["reflow-profile.webp", 680, 400, reflow()],
];
for (const [name, width, height, body] of figures) {
  const draw = await open(width, height, 2);
  await writeFile(
    media(name),
    await sharp(await draw(body))
      .webp({ quality: 88 })
      .toBuffer(),
  );
}

const encoderName: string = "h264-mp4-encoder";
const encoderModule = await import(encoderName).catch(() => undefined);
if (!encoderModule) console.log("h264-mp4-encoder is not installed; the clip is unchanged.");
else {
  const [width, height, fps] = [704, 396, 25]; // 16:9
  const encoder = await (encoderModule.default ?? encoderModule).createH264MP4Encoder();
  Object.assign(encoder, { width: width * 2, height: height * 2, frameRate: fps });
  Object.assign(encoder, { quantizationParameter: 26, groupOfPictures: fps * 2 });
  encoder.initialize();
  const draw = await open(width, height, 2, SCREEN);
  for (let i = 0; i < 2 * (MOVE.time + MOVE.pause) * fps; i++) {
    const frame = sharp(await draw(slider(i / fps)));
    encoder.addFrameRgba(await frame.ensureAlpha().raw().toBuffer());
  }
  encoder.finalize();
  await writeFile(media("5c1de000-0001.mp4"), encoder.FS.readFile(encoder.outputFilename));
  encoder.delete();
}
await browser.close();
