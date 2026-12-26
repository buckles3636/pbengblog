import { HttpError, readBody } from "../../../../../lib/http";
import { storeMedia } from "../../../../../lib/media";
import { ownerRoute } from "../../../lib/route";

export const POST = ownerRoute(async (request) => {
  const bytes = await readBody(request, 13 * 1024 * 1024);
  const headers = { "Content-Type": request.headers.get("content-type") ?? "" };
  const form = await new Response(new Uint8Array(bytes), { headers }).formData().catch(() => {
    throw new HttpError(400, "Expected multipart file upload");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "A file is required");
  return Response.json(await storeMedia(Buffer.from(await file.arrayBuffer()), file.name));
});
