import { guard } from "../../../../../lib/auth";
import { dataDir } from "../../../../../lib/env";
import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["mp4", "video/mp4"],
]);

/** An uploaded file for the owner. Answers byte ranges, which video players ask for. */
export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  const denied = await guard(request);
  if (denied) return denied;
  const { name } = await context.params;
  const type = TYPES.get(/^[a-f0-9-]+\.(\w+)$/.exec(name)?.[1] ?? "");
  if (!type) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(dataDir, "uploads", name));
    const headers: Record<string, string> = {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Accept-Ranges": "bytes",
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
    if (range && (range[1] || range[2])) {
      const size = data.length;
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(end, size - 1);
      if (start > end || start >= size)
        return new Response(null, {
          status: 416,
          headers: { ...headers, "Content-Range": `bytes */${size}` },
        });
      return new Response(new Uint8Array(data.subarray(start, end + 1)), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}` },
      });
    }
    return new Response(new Uint8Array(data), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
