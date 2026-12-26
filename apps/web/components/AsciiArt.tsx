"use client";
import { useEffect, useRef } from "react";
import { createDissolve } from "../lib/dissolve";

type Props = {
  frame: string;
  accent: string;
  src?: string;
  frames?: string[];
  accents?: string[];
  fps: number;
  /** Optional photo: the card alternates between the ASCII scene and the photo every few
   *  seconds while on screen, and hover/focus holds the photo. */
  photo?: string;
  photoEager?: boolean;
  /** "hover": animate while the nearest [data-art-host] is hovered or focused (or centred on touch screens).
   *  "visible": animate while on screen. */
  mode?: "hover" | "visible";
  className?: string;
};

const cache = new Map<string, Promise<{ frames: string[]; accent?: string[] }>>();
function load(src: string) {
  if (!cache.has(src))
    cache.set(
      src,
      fetch(src).then((r) => {
        if (!r.ok) throw new Error("art");
        return r.json();
      }),
    );
  return cache.get(src)!;
}
// Card cycle: ASCII dwell, photo dwell, and the dissolve between them.
const ASCII_MS = 10400,
  PHOTO_MS = 6800,
  CYCLE_MS = ASCII_MS + PHOTO_MS,
  DISSOLVE_MS = 1240,
  // Touch screens: how long a card must sit (85%+) in view before it fades to the photo.
  REVEAL_DELAY_MS = 700;

/**
 * Decorative ASCII artwork. The static first frame is server-rendered; frames
 * load lazily on first interaction and only animate while in view. Text is set
 * with textContent, so artwork can never inject markup. With a photo, the
 * ASCII scene is the resting state; on hover/focus a canvas transition turns
 * it cell by cell into the photo (and back).
 */
export default function AsciiArt({
  frame,
  accent,
  src,
  frames,
  accents,
  fps,
  photo,
  photoEager,
  mode = "hover",
  className,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLPreElement>(null);
  const acc = useRef<HTMLPreElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const root = box.current!,
      el = base.current!,
      ac = acc.current!,
      cv = canvas.current,
      pic = img.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(hover: none)");
    const host = (root.closest("[data-art-host]") as HTMLElement | null) ?? root;
    let data: { frames: string[]; accent?: string[] } | null = frames
      ? { frames, accent: accents }
      : null;
    let wanted = false,
      visible = false,
      raf = 0,
      index = 0,
      last = 0,
      scale = 1;
    // Transition state: 0 = photo, 1 = ASCII. ASCII is the resting state.
    let progress = 1,
      target = progress,
      traf = 0,
      tlast = 0;
    // Auto-cycle: while visible and not hovered, alternate ASCII and photo. The phase
    // comes from the wall clock, so every card on the page switches at the same moment.
    let auto = false,
      timer = 0,
      revealTimer = 0;
    const dissolve = photo && cv && pic ? createDissolve(root, el, ac, cv, pic) : null;

    const show = (i: number) => {
      if (!data) return;
      el.textContent = data.frames[i];
      ac.textContent = data.accent?.[i] ?? "";
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / fps) return;
      last = now;
      index = (index + 1) % data!.frames.length;
      show(index);
    };
    const setState = () => {
      root.dataset.state = progress >= 1 ? "ascii" : progress <= 0 ? "photo" : "between";
    };

    const animateTo = (t: number) => {
      target = t;
      if (!photo) return;
      if (reduce.matches) {
        progress = target;
        setState();
        return;
      }
      if (!traf) {
        tlast = performance.now();
        const step = (now: number) => {
          const dt = now - tlast;
          tlast = now;
          progress +=
            Math.sign(target - progress) * Math.min(Math.abs(target - progress), dt / DISSOLVE_MS);
          setState();
          if (root.dataset.state === "between") dissolve?.draw(progress, scale);
          if (progress !== target) traf = requestAnimationFrame(step);
          else {
            traf = 0;
            update();
          }
        };
        traf = requestAnimationFrame(step);
      }
    };
    const stopAnim = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const cycle = () => {
      clearTimeout(timer);
      timer = 0;
      // Touch screens reveal the photo by scrolling instead (see the observer below).
      if (!photo || coarse.matches || reduce.matches || !visible || wanted) return;
      const phase = Date.now() % CYCLE_MS;
      const photoPhase = phase >= ASCII_MS;
      // Never dissolve into a photo that has not loaded; it joins the next photo phase.
      auto = photoPhase && !!(pic?.complete && pic.naturalWidth);
      timer = window.setTimeout(
        () => {
          timer = 0;
          cycle();
          update();
        },
        (photoPhase ? CYCLE_MS : ASCII_MS) - phase + 20,
      );
    };
    const update = async () => {
      const active = wanted && visible;
      if (photo) {
        if (!visible || wanted || reduce.matches) auto = false;
        // Cards: the ASCII scene animates while on screen; hover/focus reveals the photo.
        if (visible && !data && src) {
          try {
            data = await load(src);
          } catch {
            data = null;
          }
        }
        if (!timer) cycle();
        if (active || (auto && visible)) {
          stopAnim();
          if (progress > 0) animateTo(0);
          return;
        }
        if (progress < 1) {
          stopAnim();
          animateTo(1);
          return;
        }
        if (visible && !reduce.matches && data) {
          if (!raf) raf = requestAnimationFrame(tick);
        } else stopAnim();
        return;
      }
      const run = active;
      if (run && !data && src) {
        try {
          data = await load(src);
        } catch {
          data = null;
        }
      }
      const anim = run && !reduce.matches && data;
      if (anim && !raf) raf = requestAnimationFrame(tick);
      if (!anim) stopAnim();
      if (!run && mode === "hover" && data && index !== 0) {
        index = 0;
        show(0);
      }
    };
    setState();
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        // Touch devices cannot hover: a card scrolled (almost) fully into view counts as
        // hovered, so photo cards turn into their photo as you scroll to them.
        if (!visible) {
          clearTimeout(timer);
          timer = 0;
        }
        if (photo && mode === "hover" && coarse.matches) {
          // Wait a moment before revealing, so cards scrolled past quickly stay ASCII.
          if (entry.intersectionRatio > 0.85) {
            if (!wanted && !revealTimer)
              revealTimer = window.setTimeout(() => {
                revealTimer = 0;
                wanted = true;
                update();
              }, REVEAL_DELAY_MS);
          } else {
            clearTimeout(revealTimer);
            revealTimer = 0;
            wanted = false;
          }
        } else if (mode === "visible" || coarse.matches)
          wanted = entry.intersectionRatio > (mode === "visible" ? 0 : 0.85);
        update();
      },
      { threshold: [0, 0.85] },
    );
    io.observe(root);
    // Glyph advances are pixel-rounded at small sizes; correct the scale so the grid always fits.
    const fit = () => {
      el.style.transform = ac.style.transform = "";
      const want = root.clientWidth * 0.93;
      const actual = el.scrollWidth;
      scale = 1;
      if (actual && want) {
        const k = Math.min(1.2, want / actual);
        if (Math.abs(k - 1) > 0.01) {
          el.style.transform = ac.style.transform = `scale(${k})`;
          scale = k;
        }
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    document.fonts?.ready.then(fit);
    const on = () => {
      wanted = true;
      update();
    };
    const off = () => {
      if (coarse.matches) return;
      wanted = mode === "visible";
      // Leaving a card hands it back to the shared clock (ASCII or photo, in step with the rest).
      auto = false;
      clearTimeout(timer);
      timer = 0;
      update();
    };
    if (mode === "hover") {
      host.addEventListener("pointerenter", on);
      host.addEventListener("pointerleave", off);
      host.addEventListener("focusin", on);
      host.addEventListener("focusout", off);
    } else wanted = true;
    reduce.addEventListener("change", update);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(traf);
      clearTimeout(timer);
      clearTimeout(revealTimer);
      host.removeEventListener("pointerenter", on);
      host.removeEventListener("pointerleave", off);
      host.removeEventListener("focusin", on);
      host.removeEventListener("focusout", off);
      reduce.removeEventListener("change", update);
    };
  }, [src, frames, accents, fps, mode, photo]);
  return (
    <div
      ref={box}
      className={`ascii ${photo ? "has-photo" : ""} ${className ?? ""}`}
      aria-hidden="true"
      data-state="ascii"
    >
      {photo && (
        <>
          <img
            ref={img}
            className="ascii-photo"
            src={photo}
            alt=""
            loading={photoEager ? "eager" : "lazy"}
            decoding="async"
          />
          <canvas ref={canvas} className="ascii-canvas" />
        </>
      )}
      <pre ref={base}>{frame}</pre>
      <pre ref={acc} className="ascii-accent">
        {accent}
      </pre>
    </div>
  );
}
