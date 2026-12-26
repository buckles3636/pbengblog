"use client";
import { useEffect, useRef } from "react";
import { drawField } from "../lib/magnetic-field";

/**
 * Dot-matrix magnetic field: a slowly turning two-pole rotor plus a third pole
 * that follows the pointer. Each grid point draws a short needle aligned with
 * the local field. Decorative; pauses off screen; static with reduced motion.
 */
export default function FieldCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let scale = 1;
    let raf = 0;
    let visible = false;
    let ready = false;
    let angle = 0.6;
    let last = 0;
    let lastReadout = 0;
    const pointer = { x: 0.72, y: 0.4, active: false, tx: 0.72, ty: 0.4 };
    const resize = () => {
      const r = cv.getBoundingClientRect();
      scale = Math.min(2, devicePixelRatio || 1);
      width = r.width;
      height = r.height;
      cv.width = Math.round(width * scale);
      cv.height = Math.round(height * scale);
      draw();
    };
    const draw = () => {
      if (!width) return;
      const peak = drawField(ctx, { width, height, scale, angle, pointer });
      const now = performance.now();
      if (now - lastReadout > 120) {
        lastReadout = now;
        if (readout.current)
          readout.current.textContent = `B-FIELD  X ${pointer.x.toFixed(2)}  Y ${pointer.y.toFixed(2)}  |B| ${peak.toFixed(2)}`;
      }
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30 fps is plenty for a decorative field
      const dt = Math.min(64, now - (last || now));
      last = now;
      angle += dt * 0.00035;
      if (!pointer.active) {
        pointer.tx = 0.72 + Math.cos(now * 0.0004) * 0.14;
        pointer.ty = 0.5 + Math.sin(now * 0.0007) * 0.28;
      }
      pointer.x += (pointer.tx - pointer.x) * 0.18;
      pointer.y += (pointer.ty - pointer.y) * 0.18;
      draw();
    };
    const sync = () => {
      if (!ready) return;
      const run = visible && !reduce.matches && !document.hidden;
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(loop);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (!run) draw();
    };
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      pointer.tx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      pointer.ty = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      pointer.active = true;
      if (!raf) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
        draw();
      }
    };
    const leave = () => (pointer.active = false);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(cv);
    const start = () => {
      ready = true;
      sync();
    };
    const idle =
      "requestIdleCallback" in window
        ? requestIdleCallback(start, { timeout: 2500 })
        : setTimeout(start, 1200);
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerleave", leave);
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    const themeObs = new MutationObserver(draw);
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      if ("cancelIdleCallback" in window) cancelIdleCallback(idle as number);
      else clearTimeout(idle as ReturnType<typeof setTimeout>);
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      themeObs.disconnect();
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerleave", leave);
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <figure className="field" aria-hidden="true">
      <canvas ref={canvas} />
      <figcaption>
        <span ref={readout}>B-FIELD X 0.72 Y 0.40 |B| 0.00</span>
        <span>FIG. 00 / ROTATING FIELD</span>
      </figcaption>
    </figure>
  );
}
