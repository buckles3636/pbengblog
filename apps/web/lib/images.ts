import fs from "node:fs";
import path from "node:path";

/** Local images by URL, with the widths of their WebP variants. See scripts/assemble-public.ts. */
export type ImageManifest = Record<string, { width: number; height: number; widths: number[] }>;
export type ImageSource = { src?: string; srcSet?: string; width?: number; height?: number };

const manifest: ImageManifest = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "images.json"), "utf8"),
);

/** Size and responsive sources of a local image. Other URLs pass through. */
export function responsive(url: string | undefined): ImageSource {
  const image = url ? manifest[decodeURIComponent(url.split(/[?#]/)[0])] : undefined;
  if (!url || !image) return { src: url };
  const { width, height, widths } = image;
  if (!widths.length) return { src: url, width, height };
  const name = url.replace(/^\/media\//, "").replace(/\.[^.]+$/, "");
  const variant = (w: number) => `/media-sized/${w}/${name}.webp`;
  return {
    src: variant(widths[1] ?? widths[0]),
    srcSet: [...widths.map((w) => `${variant(w)} ${w}w`), `${url} ${width}w`].join(", "),
    width,
    height,
  };
}

/** The smallest version, for cards and thumbnails. */
export function thumbnail(url: string | undefined) {
  const { src, srcSet } = responsive(url);
  return srcSet?.split(" ")[0] ?? src;
}
