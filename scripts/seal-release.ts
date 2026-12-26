// Copies the built website into the current release with checksums, ready for scripts/deploy.py.
import { createHash } from "node:crypto";
import { cp, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { root } from "../lib/env";
import { currentRelease } from "../lib/releases";

const { id, dir, manifest } = await currentRelease();
if (manifest.preview || !manifest.articles) throw new Error("No published articles to deploy");
const site = path.join(dir, "site");
await cp(path.join(root, "apps/web/out"), site, { recursive: true });
const checksums: Record<string, string> = {};
for (const entry of await readdir(site, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = path.join(entry.parentPath, entry.name);
  const hash = createHash("sha256").update(await readFile(file));
  checksums[path.relative(site, file)] = hash.digest("hex");
}
await writeFile(path.join(dir, "site-checksums.json"), JSON.stringify(checksums, null, 2));
await writeFile(path.join(root, ".local/prepared-release"), `${path.relative(root, dir)}\n`);
console.log("Prepared release:", id);
