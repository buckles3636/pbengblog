// Notion's unofficial read API, as used by public Notion sites.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { unwrap, type NotionBlock } from "./convert";

type Records = Record<string, NotionBlock>;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function notion(endpoint: string, body: unknown): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(`https://www.notion.so/api/v3/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "PBEngBlog/0.1 content migration",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    if (response.ok) return response.json();
    if (response.status !== 429 && response.status < 500)
      throw new Error(`Notion ${endpoint}: HTTP ${response.status}`);
    await delay(1000 * 2 ** attempt);
  }
  throw new Error(`Notion ${endpoint}: retry limit reached`);
}

function add(records: Records, result: any) {
  for (const [id, value] of Object.entries(result.recordMap?.block ?? {}))
    records[id] = unwrap(value);
}

/** Every block of a page in reading order, and the ids of blocks not loaded yet. */
export function walkPage(pageId: string, records: Records) {
  const seen = new Set<string>();
  const blocks: NotionBlock[] = [];
  const missing: string[] = [];
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const block = records[id];
    if (!block) missing.push(id);
    else if (id === pageId || block.type !== "page") {
      blocks.push(block);
      block.content?.forEach(visit);
    }
  }
  visit(pageId);
  return { blocks, missing };
}

async function loadChunks(pageId: string, records: Records) {
  const seen = new Set<string>();
  let cursor: any = { stack: [] };
  for (let chunkNumber = 0; chunkNumber < 500; chunkNumber++) {
    const page = { pageId, limit: 100, cursor, chunkNumber, verticalColumns: false };
    const result = await notion("loadPageChunk", page);
    add(records, result);
    cursor = result.cursor;
    if (!cursor?.stack?.length) return;
    const key = JSON.stringify(cursor);
    if (seen.has(key)) throw new Error("Notion pagination stopped progressing");
    seen.add(key);
    await delay(150);
  }
  throw new Error("Notion page exceeds chunk limit");
}

/** Nested blocks can be left out of the chunks; asks for them by id. */
async function loadMissing(pageId: string, records: Records) {
  for (let pass = 0; pass < 20; pass++) {
    const { missing } = walkPage(pageId, records);
    if (!missing.length) return;
    for (let i = 0; i < missing.length; i += 100) {
      const requests = missing.slice(i, i + 100).map((id) => ({ id, table: "block", version: -1 }));
      add(records, await notion("syncRecordValuesMain", { requests }));
      await delay(150);
    }
    if (missing.every((id) => !records[id])) return;
  }
}

/** A page's blocks by id, kept in `dir` so a repeated import does not download them again. */
export async function fetchPage(pageId: string, dir: string): Promise<Records> {
  const file = path.join(dir, `${pageId}.source.json`);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {}
  const records: Records = {};
  await loadChunks(pageId, records);
  await loadMissing(pageId, records);
  if (records[pageId]?.type !== "page" || records[pageId]?.alive === false)
    throw new Error("Page unavailable");
  await writeFile(file, JSON.stringify(records), { mode: 0o600 });
  return records;
}
