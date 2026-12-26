import { readFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./env";

export type Manifest = { id: string; preview: boolean; articles: number; publicationId?: string };

/** The newest exported release, or the newest draft preview. */
export async function currentRelease(preview = false) {
  const pointer = path.join(dataDir, "releases", preview ? "preview-current.json" : "current.json");
  const { id } = JSON.parse(await readFile(pointer, "utf8"));
  if (typeof id !== "string" || !/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid release ID");
  const dir = path.join(dataDir, "releases", id);
  const manifest: Manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
  return { id, dir, manifest };
}
