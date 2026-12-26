import { ART_COLS, ART_ROWS } from "../../../shared/ascii-art";

const RAMP = " .:-=+*#%@";
/** Text inset within the card, matching `.ascii pre` in site.css. */
const INSET = { x: 0.035, y: 0.03, width: 0.93, height: 0.94 };

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** When each cell turns over: mostly random, sweeping left to right. */
const order = Float32Array.from({ length: ART_COLS * ART_ROWS }, (_, i) => {
  const col = i % ART_COLS;
  const row = Math.floor(i / ART_COLS);
  const noise = Math.sin((col * 12.9898 + row * 78.233) * 43758.5453) * 0.5 + 0.5;
  return 0.62 * (noise - Math.floor(noise)) + 0.38 * (col / ART_COLS);
});

/** The part of the photo that `object-fit: cover` shows in a box. */
function crop(photo: HTMLImageElement, width: number, height: number) {
  const { naturalWidth: w, naturalHeight: h } = photo;
  const aspect = width / height;
  return w / h > aspect
    ? { x: (w - h * aspect) / 2, y: 0, width: h * aspect, height: h }
    : { x: 0, y: (h - w / aspect) / 2, width: w, height: w / aspect };
}

/** Brightness and colour of the photo behind every text cell; null when another site hosts it. */
function samplePhoto(photo: HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = ART_COLS;
  canvas.height = ART_ROWS;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const k = crop(photo, width, height);
  ctx.drawImage(
    photo,
    k.x + k.width * INSET.x,
    k.y + k.height * INSET.y,
    k.width * INSET.width,
    k.height * INSET.height,
    0,
    0,
    ART_COLS,
    ART_ROWS,
  );
  let data: Uint8ClampedArray;
  try {
    ({ data } = ctx.getImageData(0, 0, ART_COLS, ART_ROWS));
  } catch {
    return null;
  }
  return Array.from(order, (_, i) => {
    const [r, g, b] = data.subarray(i * 4, i * 4 + 3);
    const brightness = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return {
      char: RAMP[Math.round(brightness * (RAMP.length - 1))],
      colour: `rgb(${r},${g},${b})`,
    };
  });
}

/** Draws the frames between a photo (progress 0) and the ASCII text over it (progress 1). */
export function createDissolve(
  root: HTMLElement,
  text: HTMLElement,
  accent: HTMLElement,
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d")!;
  const small = document.createElement("canvas");
  let sample: ReturnType<typeof samplePhoto> | null | undefined;

  function drawPhoto(width: number, height: number, cell: number, progress: number, cover: string) {
    const block = 1 + smooth(clamp(progress * 1.8)) * cell * 2.2;
    small.width = Math.max(1, Math.round(width / block));
    small.height = Math.max(1, Math.round(height / block));
    const k = crop(photo, width, height);
    small
      .getContext("2d")!
      .drawImage(photo, k.x, k.y, k.width, k.height, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = block < 1.5;
    ctx.drawImage(small, 0, 0, width, height);
    ctx.globalAlpha = smooth(clamp((progress - 0.25) / 0.75)) * 0.9;
    ctx.fillStyle = cover;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  function draw(progress: number, scale: number) {
    const { width, height } = root.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const style = getComputedStyle(root);
    const token = (name: string, fallback: string) =>
      style.getPropertyValue(name).trim() || fallback;
    const screen = token("--screen", "#111");
    const ink = token("--screen-ink", "#eee");
    const highlight = token("--screen-accent", "#ffb000");
    ctx.fillStyle = screen;
    ctx.fillRect(0, 0, width, height);

    const cellWidth = (width * INSET.width) / ART_COLS;
    if (photo.complete && photo.naturalWidth) {
      if (sample === undefined) sample = samplePhoto(photo, width, height);
      drawPhoto(width, height, cellWidth, progress, screen);
    }

    const { fontSize, fontFamily } = getComputedStyle(text);
    const fontPx = parseFloat(fontSize) * scale;
    const cellHeight = fontPx * 1.2;
    ctx.font = `${fontPx}px ${fontFamily}`;
    ctx.textBaseline = "top";
    const lines = (text.textContent ?? "").split("\n");
    const accents = (accent.textContent ?? "").split("\n");
    const front = progress * 1.25;
    order.forEach((turn, i) => {
      if (turn >= front) return;
      const col = i % ART_COLS;
      const row = Math.floor(i / ART_COLS);
      const x = width * INSET.x + col * cellWidth;
      const y = height * INSET.y + row * cellHeight;
      ctx.fillStyle = screen;
      ctx.fillRect(x, y, cellWidth + 0.5, cellHeight + 0.5);
      // Cells first take the photo's colour, then settle into the artwork's own character.
      const cell = turn < front - 0.25 ? undefined : sample?.[i];
      const char = cell?.char ?? lines[row]?.[col] ?? " ";
      if (char === " ") return;
      const own = (accents[row]?.[col] ?? " ") === " " ? ink : highlight;
      ctx.fillStyle = cell?.colour ?? own;
      ctx.fillText(char, x, y + (cellHeight - fontPx) / 2);
    });
  }
  return { draw };
}
