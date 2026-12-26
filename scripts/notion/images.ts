import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../../lib/db";
import { storeMedia } from "../../lib/media";
import { notion } from "./client";

const MAX_BYTES = 12 * 1024 * 1024;

/** Reads a response, and stops at the size limit even when the server does not announce it. */
async function readLimited(response: Response) {
  const tooLarge = new Error("Image exceeds 12 MB");
  if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) throw tooLarge;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body!) {
    size += chunk.length;
    if (size > MAX_BYTES) throw tooLarge;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Notion signs the addresses of files it hosts. */
async function signedUrl(blockId: string, url: string) {
  const source = url.startsWith("/") ? `https://www.notion.so${url}` : url;
  if (!/(?:prod-files-secure|secure.notion-static.com|attachment:)/.test(source)) return source;
  const { signedUrls } = await notion("getSignedFileUrls", {
    urls: [{ permissionRecord: { table: "block", id: blockId }, url: source }],
  });
  return signedUrls?.[0] ?? source;
}

/** Stores a block's image once and returns its /media address. */
export async function importImage(blockId: string, url: string, dir: string): Promise<string> {
  const key = createHash("sha256")
    .update(blockId + url)
    .digest("hex");
  const cacheFile = path.join(dir, `image-${key}.json`);
  try {
    const cached = JSON.parse(await readFile(cacheFile, "utf8")).url;
    const known = "SELECT 1 FROM media WHERE filename=$1";
    if ((await db().query(known, [path.basename(cached)])).rowCount) return cached;
  } catch {}
  const target = new URL(await signedUrl(blockId, url));
  if (target.protocol !== "https:") throw new Error("Image must use HTTPS");
  const response = await fetch(target, { signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const name = decodeURIComponent(target.pathname.split("/").pop() || "Notion image");
  const stored = await storeMedia(await readLimited(response), name);
  await writeFile(cacheFile, JSON.stringify(stored), { mode: 0o600 });
  return stored.url;
}
