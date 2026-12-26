import { z } from "zod";
import { readJson } from "../../../../../lib/http";
import { enqueuePublication, publicationStatus } from "../../../../../lib/publications";
import { ownerRoute } from "../../../lib/route";

const input = z
  .object({ postId: z.uuid(), version: z.number().int().positive(), requestId: z.uuid() })
  .strict();

export const GET = ownerRoute(async () =>
  Response.json(await publicationStatus(), { headers: { "Cache-Control": "private, no-store" } }),
);

export const POST = ownerRoute(async (request) => {
  const { postId, version, requestId } = input.parse(await readJson(request));
  return Response.json(await enqueuePublication(postId, version, requestId), { status: 202 });
});
