import { z } from "zod";
import { readJson } from "../../../../../lib/http";
import { createTag, listTags } from "../../../../../lib/tags";
import { tagNameSchema } from "../../../../../shared/article-schema";
import { ownerRoute } from "../../../lib/route";

const input = z.object({ name: tagNameSchema });

export const GET = ownerRoute(async () => Response.json(await listTags()));

export const POST = ownerRoute(async (request) => {
  const { name } = input.parse(await readJson(request));
  return Response.json(await createTag(name), { status: 201 });
});
