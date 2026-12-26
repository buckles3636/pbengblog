"use client";
import { useEffect, useRef } from "react";
import { site } from "../../../site/config";

/**
 * Cover image that resolves from coarse pixels to full detail once loaded.
 * The real <img> is always present, so content never waits on the effect.
 */
export default function PixelReveal({
  src,
  srcSet,
  sizes,
  alt,
  width,
  height,
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  width?: number;
  height?: number;
}) {
  const img = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const im = img.current!;
    const cv = canvas.current!;
    if (site.plain || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let cancelled = false;
    const run = () => {
      if (cancelled || !im.naturalWidth) return;
      const r = im.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      cv.width = Math.round(r.width);
      cv.height = Math.round(r.height);
      cv.hidden = false;
      const small = document.createElement("canvas");
      const sctx = small.getContext("2d")!;
      const sizes = [48, 24, 12, 6, 3];
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.max(0, Math.floor((now - start) / 70));
        if (k >= sizes.length) {
          cv.hidden = true;
          return;
        }
        const block = sizes[k];
        small.width = Math.max(1, Math.ceil(cv.width / block));
        small.height = Math.max(1, Math.ceil(cv.height / block));
        sctx.drawImage(im, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(small, 0, 0, cv.width, cv.height);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (im.complete) run();
    else im.addEventListener("load", run, { once: true });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [src]);
  return (
    <div className="pixel-reveal">
      <img
        ref={img}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        fetchPriority="high"
        decoding="async"
      />
      <canvas ref={canvas} hidden aria-hidden="true" />
    </div>
  );
}
