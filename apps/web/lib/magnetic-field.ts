export type FieldState = {
  /** Size in CSS pixels, and device pixels per CSS pixel. */
  width: number;
  height: number;
  scale: number;
  /** Rotor angle in radians. */
  angle: number;
  /** Third pole, as a fraction of the size. It is stronger while a visitor moves it. */
  pointer: { x: number; y: number; active: boolean };
};

type Pole = { x: number; y: number; charge: number };

function fieldAt(x: number, y: number, poles: Pole[]) {
  let bx = 0;
  let by = 0;
  for (const pole of poles) {
    const dx = x - pole.x;
    const dy = y - pole.y;
    const d2 = dx * dx + dy * dy + 120;
    bx += (pole.charge * dx) / d2;
    by += (pole.charge * dy) / d2;
  }
  const magnitude = Math.hypot(bx, by);
  return { magnitude, ux: bx / magnitude, uy: by / magnitude };
}

function themeColors(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(canvas);
  return {
    ink: style.getPropertyValue("--ink").trim() || "#111",
    accent: style.getPropertyValue("--accent").trim() || "#8f5200",
    faint: style.getPropertyValue("--line").trim() || "#ccc",
  };
}

/** Draws a grid of needles along the field. Returns the highest strength near the pointer, 0 to 1. */
export function drawField(ctx: CanvasRenderingContext2D, state: FieldState): number {
  const { width, height, scale, angle, pointer } = state;
  const { ink, accent, faint } = themeColors(ctx.canvas);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const step = width < 420 ? 14 : 16;
  const radius = Math.min(width, height) * 0.22;
  const dx = Math.cos(angle) * radius;
  const dy = Math.sin(angle) * radius;
  const north = { x: width * 0.42 + dx, y: height * 0.5 + dy, charge: 1 };
  const south = { x: width * 0.42 - dx, y: height * 0.5 - dy, charge: -1 };
  const third = { x: pointer.x * width, y: pointer.y * height, charge: pointer.active ? 1.4 : 0.7 };
  const poles = [north, south, third];

  let peak = 0;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  for (let y = step / 2; y < height; y += step)
    for (let x = step / 2; x < width; x += step) {
      const { magnitude, ux, uy } = fieldAt(x, y, poles);
      const strength = Math.min(1, magnitude * 26);
      if (strength < 0.08) {
        ctx.fillStyle = faint;
        ctx.fillRect(x - 1, y - 1, 2, 2);
        continue;
      }
      const near = Math.hypot(x - third.x, y - third.y) < step * 3.2;
      const length = 2 + strength * (step * 0.42);
      ctx.strokeStyle = near ? accent : ink;
      ctx.globalAlpha = near ? 1 : 0.25 + strength * 0.6;
      ctx.beginPath();
      ctx.moveTo(x - ux * length, y - uy * length);
      ctx.lineTo(x + ux * length, y + uy * length);
      ctx.stroke();
      if (near) peak = Math.max(peak, strength);
    }

  ctx.globalAlpha = 1;
  for (const [pole, color] of [
    [north, accent],
    [south, ink],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return peak;
}
