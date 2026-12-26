"use client";
import { useEffect, useRef } from "react";
import { playArt, type Playback } from "../lib/art-player";

type Props = Omit<Playback, "mode"> & {
  mode?: Playback["mode"];
  /** The first frame, rendered on the server. */
  frame: string;
  accent: string;
  /** The scene alternates with this photo; hovering or focusing the card holds the photo. */
  photo?: string;
};

/** Decorative ASCII artwork. Frames load once it is needed and play only while on screen. */
export default function AsciiArt(props: Props) {
  const { frame, accent, src, frames, accents, fps, photo, mode = "hover" } = props;
  const root = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLPreElement>(null);
  const overlay = useRef<HTMLPreElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(
    () =>
      playArt(
        {
          root: root.current!,
          base: base.current!,
          accent: overlay.current!,
          photo: image.current,
          canvas: canvas.current,
        },
        { src, frames, accents, fps, mode },
      ),
    [src, frames, accents, fps, mode, photo],
  );
  return (
    <div
      ref={root}
      className={`ascii ${photo ? "has-photo" : ""}`}
      aria-hidden="true"
      data-state="ascii"
    >
      {photo && (
        <>
          <img
            ref={image}
            className="ascii-photo"
            src={photo}
            alt=""
            loading="lazy"
            decoding="async"
          />
          <canvas ref={canvas} className="ascii-canvas" />
        </>
      )}
      <pre ref={base}>{frame}</pre>
      <pre ref={overlay} className="ascii-accent">
        {accent}
      </pre>
    </div>
  );
}
