// The demo's project pictures: whole objects seen from the front, flat fills and an ink outline.
import type { Colors } from "./colors";

export const COVER = { width: 840, height: 606 }; // the shape of a card

export function covers({ ink, body, metal, deep, hue, tint }: Colors): Record<string, string> {
  const outline = `stroke="${ink}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
  const box = (x: number, y: number, w: number, h: number, fill: string, r = 10) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${outline}/>`;
  const disc = (x: number, y: number, r: number, fill: string) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${outline}/>`;
  const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}" ${outline}/>`;
  /** A solid bar with an outline, so it also shows on dark paper. */
  const bar = (d: string, width: number, fill: string) =>
    ["", ink, fill]
      .slice(1)
      .map(
        (stroke, i) =>
          `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width - i * 14}"
            stroke-linejoin="round" stroke-linecap="round"/>`,
      )
      .join("");
  const flat = (x: number, y: number, w: number, h: number, fill: string, r = 4) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const spot = (x: number, y: number, r: number, fill = ink) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const around = (n: number, draw: (degrees: number) => string) =>
    Array.from({ length: n }, (_, i) => draw((360 / n) * i)).join("");

  return {
    // A motor in its cradle; its arm presses on a load cell.
    "torque-sensor":
      shape("M196 500l58-250h112l58 250z", metal) +
      bar("M310 258H640", 46, deep) +
      disc(310, 258, 172, hue) +
      disc(310, 258, 104, body) +
      around(4, (a) => `<g transform="rotate(${a + 45} 310 258)">${spot(310, 120, 13)}</g>`) +
      disc(310, 258, 36, metal) +
      spot(310, 258, 9) +
      box(616, 206, 60, 128, body, 12) +
      box(546, 330, 200, 84, tint, 12) +
      bar("M602 372H690", 44, body) +
      box(576, 414, 140, 86, metal, 6) +
      box(80, 500, 680, 46, body, 12),

    // The door with its window, the shelf behind it and the controller.
    "thermal-chamber":
      box(150, 512, 70, 40, deep, 8) +
      box(620, 512, 70, 40, deep, 8) +
      box(90, 54, 660, 466, body, 34) +
      box(134, 98, 412, 378, metal, 22) +
      box(178, 142, 324, 290, tint, 14) +
      disc(340, 226, 54, body) +
      around(
        3,
        (a) =>
          `<path d="M340 226q-6-26 12-40q16 16-12 40z" fill="${ink}" transform="rotate(${a} 340 226)"/>`,
      ) +
      box(240, 318, 86, 34, hue, 6) +
      box(354, 300, 74, 52, hue, 6) +
      bar("M192 366H488", 26, body) +
      bar("M524 236V338", 34, deep) +
      box(594, 118, 112, 80, deep, 10) +
      flat(616, 148, 44, 20, tint) +
      flat(668, 148, 16, 20, tint) +
      disc(650, 284, 42, hue) +
      `<path d="M650 284V252" ${outline}/>` +
      disc(650, 398, 18, body),

    // A camera on its carriage, between the two feet of the rail.
    "camera-slider":
      box(58, 452, 104, 98, deep, 12) +
      box(678, 452, 104, 98, deep, 12) +
      box(40, 398, 760, 66, metal, 14) +
      bar("M84 431H756", 20, body) +
      disc(98, 431, 20, body) +
      disc(742, 431, 20, body) +
      box(262, 352, 316, 82, hue, 14) +
      spot(300, 393, 9) +
      spot(540, 393, 9) +
      box(372, 312, 96, 44, metal, 6) +
      shape("M334 110l26-52h120l26 52z", metal) +
      box(214, 100, 412, 216, body, 28) +
      flat(218, 152, 58, 112, deep, 0) +
      `<path d="M276 104V312" ${outline}/>` +
      box(248, 78, 60, 26, hue, 8) +
      disc(432, 208, 92, deep) +
      disc(432, 208, 62, tint) +
      disc(432, 208, 28, ink) +
      spot(412, 186, 11, body) +
      spot(584, 144, 13, hue),

    // The board on the plate, heat above it and the controller below.
    "reflow-hot-plate":
      [276, 420, 564].map((x) => bar(`M${x} 172q-34-32 0-62t0-62`, 27, tint)).join("") +
      box(214, 222, 412, 34, hue, 6) +
      box(258, 186, 84, 38, deep, 5) +
      box(384, 198, 48, 26, body, 5) +
      box(474, 178, 104, 46, deep, 5) +
      box(110, 254, 620, 62, metal, 12) +
      box(216, 314, 46, 34, deep, 4) +
      box(578, 314, 46, 34, deep, 4) +
      box(76, 346, 688, 176, body, 26) +
      box(136, 388, 248, 92, deep, 12) +
      [164, 224, 284].map((x) => flat(x, 410, 40, 48, tint, 6)).join("") +
      spot(344, 418, 7, tint) +
      disc(516, 434, 34, hue) +
      `<path d="M516 434L534 412" ${outline}/>` +
      disc(640, 434, 34, body) +
      box(140, 520, 70, 30, deep, 6) +
      box(630, 520, 70, 30, deep, 6),

    // Two links, a cable along them and the light they hold.
    "lamp-arm":
      `<path d="M486 262L700 262L806 548H380z" fill="${tint}"/>` +
      box(70, 474, 292, 72, body, 18) +
      bar("M196 452L300 212", 44, metal) +
      bar("M300 212L560 108", 44, metal) +
      box(144, 424, 104, 54, deep, 10) +
      disc(196, 440, 27, body) +
      disc(300, 212, 42, hue) +
      spot(300, 212, 11) +
      shape("M546 254a47 47 0 0 0 94 0z", body) +
      shape("M470 256q8-142 122-168q116 26 124 168z", hue) +
      box(556, 60, 74, 42, deep, 10),

    // The slotted disc and the two light gates that read it.
    "encoder-disc":
      disc(330, 302, 250, metal) +
      around(
        16,
        (a) => `<path d="M310 82h40l-7 62h-26z" fill="${ink}" transform="rotate(${a} 330 302)"/>`,
      ) +
      disc(330, 302, 122, hue) +
      disc(330, 302, 48, body) +
      spot(330, 302, 12) +
      around(3, (a) => `<g transform="rotate(${a} 330 302)">${spot(330, 218, 11)}</g>`) +
      [172, 366]
        .map((y) => box(496, y, 170, 80, deep, 12) + box(520, y + 24, 52, 32, tint, 6))
        .join("") +
      box(652, 92, 116, 420, body, 16) +
      spot(710, 128, 11) +
      spot(710, 476, 11) +
      box(686, 254, 48, 98, hue, 6),
  };
}
