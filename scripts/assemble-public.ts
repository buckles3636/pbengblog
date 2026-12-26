// Builds apps/web/public (generated, git-ignored) from site/public, the ASCII art and,
// for a release, its published media. Also writes responsive WebP variants and
// apps/web/images.json, which the pages read for sizes and srcset.
import { access, cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { dataDir, root } from "../lib/env";
import type { ImageManifest } from "../apps/web/lib/images";

const WIDTHS = [640, 1280, 1920];
const snapshot = process.env.CONTENT_SNAPSHOT;
const site = path.join(root, "site");
const out = path.join(root, "apps/web/public");
const sized = path.join(out, "media-sized");

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  );

async function copy(from: string, to: string, filter?: (source: string) => boolean) {
  if (await exists(from)) await cp(from, to, { recursive: true, preserveTimestamps: true, filter });
}

/** Files below a directory, as paths relative to it. */
async function filesIn(dir: string) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll(path.sep, "/"));
}

const onlyJson = (dir: string) => (source: string) => source === dir || source.endsWith(".json");

await mkdir(out, { recursive: true });
for (const name of await readdir(out))
  if (name !== "media-sized") await rm(path.join(out, name), { recursive: true });

// A release carries its own media; the preview images in site/public/media stay out of it.
const previewMedia = path.join(site, "public/media");
await copy(path.join(site, "public"), out, (source) => !snapshot || source !== previewMedia);
await copy(path.join(site, "art"), path.join(out, "art"), onlyJson(path.join(site, "art")));
if (snapshot) {
  const generated = path.join(dataDir, "ascii-art");
  await copy(path.join(path.dirname(snapshot), "media"), path.join(out, "media"));
  await copy(generated, path.join(out, "art/generated"), onlyJson(generated));
}

const manifest: ImageManifest = {};
const variants = new Set<string>();

async function describe(file: string) {
  const source = path.join(out, file);
  const { width, height } = await sharp(source)
    .metadata()
    .catch(() => ({ width: 0, height: 0 }));
  if (!width || !height) return;
  const image = (manifest[`/${file}`] = { width, height, widths: [] as number[] });
  if (!/^media\/.*\.(jpe?g|png|webp)$/i.test(file)) return;
  const changed = (await stat(source)).mtimeMs;
  for (const w of WIDTHS.filter((w) => width > w * 1.1)) {
    const variant = `${w}/${file.slice("media/".length).replace(/\.[^.]+$/, "")}.webp`;
    const target = path.join(sized, variant);
    image.widths.push(w);
    variants.add(variant);
    const made = await stat(target).catch(() => null);
    if (made && made.mtimeMs >= changed) continue;
    await mkdir(path.dirname(target), { recursive: true });
    await sharp(source).rotate().resize({ width: w }).webp({ quality: 78 }).toFile(target);
  }
}

const queue = (await filesIn(out)).filter(
  (file) => !file.startsWith("media-sized/") && /\.(jpe?g|png|gif|webp)$/i.test(file),
);

const images = queue.length;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) await describe(queue.shift()!);
  }),
);
for (const file of await filesIn(sized)) if (!variants.has(file)) await rm(path.join(sized, file));
await writeFile(path.join(root, "apps/web/images.json"), JSON.stringify(manifest));
console.log(`Public files ready: ${images} images, ${variants.size} responsive variants.`);
