// Draws the demo's charts, the lamp arm cover and the slider clip into site/public/media.
// Usage: npx tsx site/content/figures.ts
// The clip needs an encoder that is not a dependency: npm install --no-save h264-mp4-encoder
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { root } from "../../lib/env";

const INK = "#26272b";
const MUTED = "#66676d";
const GRID = "#e3e3e6";
const PAPER = "#f5f5f6";
const MARKER = "#cdf38b";
const media = (name: string) => path.join(root, "site/public/media", name);

type Point = [number, number];
type Style = { size?: number; weight?: number; fill?: string; anchor?: string };

const text = (x: number, y: number, value: string, style: Style = {}) =>
  `<text x="${x}" y="${y}" font-size="${style.size ?? 15}" font-weight="${style.weight ?? 400}"
    fill="${style.fill ?? MUTED}" text-anchor="${style.anchor ?? "start"}">${value}</text>`;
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
/** A marker stroke with text on it. */
const marked = (x: number, y: number, width: number, value: string) =>
  `<path d="M${x + 5} ${y - 19}h${width - 7}q3 0 2 4l-2 17q-1 5-7 5h${12 - width}q-7 0-6-6l2-15q1-5 5-5z"
    fill="${MARKER}"/>${text(x + width / 2, y, value, { fill: INK, weight: 600, anchor: "middle" })}`;

type Axis = { from: number; to: number; ticks: number[]; label: string };

/** Axes of a chart and the function that places a point in it. */
function chart(width: number, height: number, x: Axis, y: Axis) {
  const box = { left: 64, right: width - 32, top: 52, bottom: height - 52 };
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
    text(at(t, y.from)[0], box.bottom + 26, `${t}`, { anchor: "middle" }),
  );
  const labels =
    text(box.left - 36, 26, y.label) + text(box.right, height - 8, x.label, { anchor: "end" });
  return { at, axes: grid.join("") + bottom.join("") + labels };
}

const range = (from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

/** The torque sensor seen along the shaft: what the motor turns against. */
function loadPath() {
  const motor: Point = [250, 178];
  const contact: Point = [500, 178];
  const arrow = (from: Point, to: Point, width = 4) => {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const wing = (turn: number): Point => [
      to[0] - 13 * Math.cos(angle + turn),
      to[1] - 13 * Math.sin(angle + turn),
    ];
    return line([from, to], INK, width) + line([wing(0.5), to, wing(-0.5)], INK, width);
  };
  const turn = range(-2.6, -0.75, 40).map((a): Point => [
    motor[0] + 104 * Math.cos(a),
    motor[1] + 104 * Math.sin(a),
  ]);
  return (
    segment(96, 340, 584, 340, INK, 7) +
    `<path d="M190 337l34-130h52l34 130z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<rect x="458" y="226" width="84" height="111" rx="8" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
    segment(500, 186, 500, 226, INK, 12) +
    line([motor, contact], INK, 16) +
    `<circle cx="${motor[0]}" cy="${motor[1]}" r="74" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
    `<circle cx="${motor[0]}" cy="${motor[1]}" r="17" fill="${PAPER}" stroke="${INK}" stroke-width="4"/>` +
    dot(motor, 5) +
    line(turn) +
    arrow(turn.at(-2)!, turn.at(-1)!) +
    arrow([500, 88], [500, 160]) +
    segment(250, 60, 250, 40, MUTED, 1.5) +
    segment(500, 60, 500, 40, MUTED, 1.5) +
    segment(250, 50, 500, 50, MUTED, 1.5) +
    text(400, 40, "r = 50 mm", { size: 17, anchor: "middle" }) +
    text(140, 96, "τ", { size: 22, fill: INK, anchor: "end" }) +
    marked(520, 128, 34, "F") +
    text(500, 288, "load cell", { size: 16, fill: INK, anchor: "middle" }) +
    text(250, 306, "bearings", { size: 16, fill: INK, anchor: "middle" })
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
    line(down, MUTED, 2.5, 'stroke-dasharray="2 7"') +
    line(up) +
    down.map((p) => dot(p, 3.5, MUTED)).join("") +
    up.map((p) => dot(p)).join("") +
    text(...at(0.62, -1.9), "loading", { fill: INK }) +
    text(...at(1.0, 1.1), "unloading") +
    marked(x - 104, y + 8, 88, "−7 mN·m")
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
    line(target, MUTED, 2.5, 'stroke-dasharray="2 7"') +
    line(measured, INK, 3) +
    marked(at(112, 0)[0] - 28, at(0, 178)[1], 56, "4 °C")
  );
}

/** The same curve as a cover: the plate below, the time above 217 °C marked. */
function reflowCover() {
  const at = (t: number, celsius: number): Point => [96 + t * 1.96, 452 - celsius * 1.5];
  const { measured } = reflowCurves(at);
  const melted = measured.filter(([x, y], i) => y <= at(0, 217)[1] && i > 0 && x > 0);
  const [start, end] = [melted[0], melted.at(-1)!];
  return (
    line(melted, MARKER, 30) +
    segment(start[0], start[1], start[0], 452, GRID, 3) +
    segment(end[0], end[1], end[0], 452, GRID, 3) +
    line(measured, INK, 7) +
    `<rect x="96" y="468" width="648" height="34" rx="6" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
    segment(200, 502, 200, 532, INK, 7) +
    segment(640, 502, 640, 532, INK, 7)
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
    line([at(0, 70), at(40, 70)], MUTED, 2, 'stroke-dasharray="2 7"') +
    line(curve, INK, 3) +
    marked(at(16, 0)[0] - 38, at(0, 75.5)[1], 76, "+2.1 °C")
  );
}

/** Two-link arm with its cable and the spring that balances it. */
function lampArm() {
  const base: Point = [270, 452];
  const elbow: Point = [372, 208];
  const head: Point = [606, 134];
  const spring = range(0, 1, 18).map((k, i): Point => [
    300 + 104 * k,
    474 + (i === 0 || i === 18 ? 0 : i % 2 ? -11 : 11),
  ]);
  const joint = ([x, y]: Point, r: number) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${PAPER}" stroke="${INK}" stroke-width="5"/>` +
    dot([x, y], 5);
  const lift = (p: Point, dx: number, dy: number): Point => [p[0] + dx, p[1] + dy];
  return (
    segment(150, 502, 690, 502, GRID, 4) +
    `<rect x="216" y="446" width="236" height="54" rx="10" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
    line(spring, INK, 3) +
    line([lift(base, -20, -6), lift(elbow, -20, -7), lift(head, -8, -22)], MARKER, 9) +
    line([lift(base, -20, -6), lift(elbow, -20, -7), lift(head, -8, -22)], INK, 1.5) +
    line([base, elbow], INK, 13) +
    line([elbow, head], INK, 13) +
    joint(base, 23) +
    joint(elbow, 22) +
    `<path d="M${head[0] - 16} ${head[1] - 24}l52 14 38 84-132-34z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    joint(head, 13) +
    text(222, 330, "cable", { size: 19, fill: INK, anchor: "end" }) +
    text(470, 480, "spring", { size: 19, fill: INK })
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

/** One frame of the clip: the carriage above, its speed below. */
function slider(seconds: number) {
  const half = MOVE.time + MOVE.pause;
  const back = seconds >= half;
  const t = seconds % half;
  const [travelled, speed] = motion(t);
  const position = back ? MOVE.distance - travelled : travelled;
  const x = 150 + (position / MOVE.distance) * 380;
  const at = (s: number, v: number): Point => [64 + (s / (2 * half)) * 584, 316 - v * 0.6];
  const profile = (until: number) =>
    range(0, until, 180).map((s) => at(s, (s < half ? 1 : -1) * motion(s % half)[1]));
  const now = at(seconds, (back ? -1 : 1) * speed);
  const pulley = (cx: number) => {
    const angle = position / 6.4;
    return (
      `<circle cx="${cx}" cy="128" r="17" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
      segment(cx, 128, cx + 12 * Math.cos(angle), 128 + 12 * Math.sin(angle), INK, 3)
    );
  };
  return (
    `<g transform="translate(12 -2)">` +
    segment(60, 154, 620, 154, INK, 6) +
    segment(78, 154, 78, 178, INK, 6) +
    segment(602, 154, 602, 178, INK, 6) +
    segment(80, 111, 600, 111, MUTED, 3) +
    segment(80, 145, 600, 145, MUTED, 3) +
    pulley(80) +
    pulley(600) +
    `<rect x="${x - 44}" y="98" width="88" height="46" rx="7" fill="${MARKER}" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="${x - 27}" y="50" width="54" height="38" rx="6" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
    `<circle cx="${x}" cy="69" r="11" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
    segment(x, 88, x, 98, INK, 6) +
    text(64, 218, "Speed, mm/s") +
    text(616, 218, `${Math.round(position)} mm`, { fill: INK, weight: 600, anchor: "end" }) +
    [100, 0, -100]
      .map(
        (v) =>
          line([at(0, v), at(2 * half, v)], GRID, 1.5) +
          text(54, at(0, v)[1] + 5, `${v}`.replace("-", "−"), { anchor: "end" }),
      )
      .join("") +
    line(profile(2 * half), "#c3c4c9", 2.5) +
    line(profile(Math.max(seconds, 0.01)), INK, 3.5) +
    dot(now, 6) +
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

async function open(width: number, height: number, scale: number) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<style>
    @font-face { font-family: Figure; src: url(data:font/woff2;base64,${font}); font-weight: 200 800; }
    body { margin: 0; background: ${PAPER}; font-family: Figure; }
    svg { display: block; }
  </style><svg width="${width}" height="${height}">${text(0, 0, "load")}</svg>`);
  await page.evaluate(() => document.fonts.ready);
  return async (body: string) => {
    await page.locator("svg").evaluate((svg, html) => void (svg.innerHTML = html), body);
    return page.screenshot();
  };
}

// Covers have the shape of a card.
const figures: [string, number, number, string][] = [
  ["torque-load-path.webp", 680, 380, loadPath()],
  ["torque-calibration.webp", 680, 400, calibration()],
  ["thermal-step.webp", 680, 400, thermal()],
  ["reflow-hot-plate.webp", 840, 606, reflowCover()],
  ["reflow-profile.webp", 680, 400, reflow()],
  ["lamp-arm.webp", 840, 606, `<g transform="translate(0 16)">${lampArm()}</g>`],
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
  const draw = await open(width, height, 2);
  for (let i = 0; i < 2 * (MOVE.time + MOVE.pause) * fps; i++) {
    const frame = sharp(await draw(slider(i / fps)));
    encoder.addFrameRgba(await frame.ensureAlpha().raw().toBuffer());
  }
  encoder.finalize();
  await writeFile(media("5c1de000-0001.mp4"), encoder.FS.readFile(encoder.outputFilename));
  encoder.delete();
}
await browser.close();
