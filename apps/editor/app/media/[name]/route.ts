import { guard } from "../../../../../lib/auth";
import { dataDir } from "../../../../../lib/env";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  const denied = await guard(request);
  if (denied) return denied;
  const { name } = await context.params;
  if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif|mp4)$/.test(name))
    return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(dataDir, "uploads", name));
    const ext = name.split(".").pop();
    const headers: Record<string, string> = {
      "Content-Type":
        ext === "mp4"
          ? "video/mp4"
          : ext === "jpg" || ext === "jpeg"
            ? "image/jpeg"
            : `image/${ext}`,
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
