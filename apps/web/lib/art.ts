import fs from "node:fs";
import path from "node:path";
import { fallbackArt, validateArt, type ArtFile } from "../../../shared/ascii-art";

/** What a page needs to draw a project's ASCII art. Files load their frames lazily. */
export type Art = {
  frame: string;
  accent: string;
  fps: number;
  label: string;
  src?: string;
  frames?: string[];
  accents?: string[];
};

function read(url: string, slug: string): ArtFile | undefined {
  try {
    const art = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", url), "utf8"));
    return art.slug === slug && !validateArt(art).length ? art : undefined;
  } catch {
    return undefined;
  }
}

/** Reviewed art first, then generated art, then the procedural title plate. */
export function artFor(slug: string, title: string): Art {
  const src = [`/art/${slug}.json`, `/art/generated/${slug}.json`].find((url) => read(url, slug));
  const art = (src && read(src, slug)) || fallbackArt(slug, title);
  return {
    frame: art.frames[0],
    accent: art.accent?.[0] ?? "",
    fps: art.fps,
    label: art.concept,
    ...(src ? { src } : { frames: art.frames, accents: art.accent }),
  };
}
