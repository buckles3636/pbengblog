"use client";
import { useEffect, useRef } from "react";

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
    let w = 0,
      h = 0,
      dpr = 1,
      raf = 0,
      visible = false,
      angle = 0.6,
      last = 0,
      lastReadout = 0;
    const pointer = { x: 0.72, y: 0.4, active: false, tx: 0.72, ty: 0.4 };
    const resize = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      draw();
    };
    const colors = () => {
      const s = getComputedStyle(cv);
      return {
        ink: s.getPropertyValue("--ink").trim() || "#111",
        accent: s.getPropertyValue("--accent").trim() || "#8f5200",
        faint: s.getPropertyValue("--line").trim() || "#ccc",
      };
    };
    const draw = () => {
      if (!w) return;
      const { ink, accent, faint } = colors();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const step = w < 420 ? 14 : 16;
      const cx = w * 0.42,
        cy = h * 0.5,
        rr = Math.min(w, h) * 0.22;
      const poles = [
        { x: cx + Math.cos(angle) * rr, y: cy + Math.sin(angle) * rr, q: 1 },
        { x: cx - Math.cos(angle) * rr, y: cy - Math.sin(angle) * rr, q: -1 },
        { x: pointer.x * w, y: pointer.y * h, q: pointer.active ? 1.4 : 0.7 },
      ];
      let peak = 0;
      for (let y = step / 2; y < h; y += step)
        for (let x = step / 2; x < w; x += step) {
          let bx = 0,
            by = 0;
          for (const p of poles) {
            const dx = x - p.x,
              dy = y - p.y;
            const d2 = dx * dx + dy * dy + 120;
            bx += (p.q * dx) / d2;
            by += (p.q * dy) / d2;
          }
          const mag = Math.hypot(bx, by);
          const m = Math.min(1, mag * 26);
          const near = Math.hypot(x - poles[2].x, y - poles[2].y) < step * 3.2;
          if (m < 0.08) {
            ctx.fillStyle = faint;
            ctx.fillRect(x - 1, y - 1, 2, 2);
            continue;
          }
          const len = 2 + m * (step * 0.42);
          const ux = bx / mag,
            uy = by / mag;
          ctx.strokeStyle = near ? accent : ink;
          ctx.globalAlpha = near ? 1 : 0.25 + m * 0.6;
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x - ux * len, y - uy * len);
          ctx.lineTo(x + ux * len, y + uy * len);
          ctx.stroke();
          if (near) peak = Math.max(peak, m);
        }
      ctx.globalAlpha = 1;
      for (const [k, p] of poles.slice(0, 2).entries()) {
        ctx.fillStyle = k ? ink : accent;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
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
    let ready = false;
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
