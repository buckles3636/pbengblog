// Renders the scenes in site/art/scenes.ts to the JSON files beside it.
// Usage: npx tsx scripts/art/render.ts [--preview slug-fragment]
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { scenes } from "../../site/art/scenes";
import { COLS, ROWS } from "./raster";
import { validateArt, type ArtFile } from "../../shared/ascii-art";
import { root } from "../../lib/env";

const out = path.join(root, "site/art");
const preview = process.argv.includes("--preview")
  ? process.argv[process.argv.indexOf("--preview") + 1]
  : "";
for (const s of scenes) {
  const frames: string[] = [];
  const accent: string[] = [];
  for (let i = 0; i < s.frames; i++) {
    const f = s.draw(i, s.frames).frame();
    frames.push(f.text);
    accent.push(f.accent);
  }
  const art: ArtFile = {
    version: 1,
    slug: s.slug,
    cols: COLS,
    rows: ROWS,
    fps: s.fps,
    concept: s.concept,
    source: "handmade",
    frames,
    accent,
  };
  const problems = validateArt(art);
  if (problems.length) throw new Error(`${s.slug}: ${problems.join("; ")}`);
  await writeFile(path.join(out, `${s.slug}.json`), JSON.stringify(art) + "\n");
  if (preview && s.slug.includes(preview)) {
    for (const k of [0, Math.floor(s.frames / 2)])
      console.log(`--- ${s.slug} frame ${k}\n${frames[k]}\n`);
  }
}
console.log(`Rendered ${scenes.length} artworks to ${path.relative(process.cwd(), out)}`);
