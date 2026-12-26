import { z } from "zod";
import { readJson } from "../../../../../../lib/http";
import { renameTag } from "../../../../../../lib/tags";
import { tagNameSchema } from "../../../../../../shared/article-schema";
import { ownerRoute, routeId, type IdContext } from "../../../../lib/route";

const input = z.object({ name: tagNameSchema, previousName: tagNameSchema });

export const PUT = ownerRoute<IdContext>(async (request, context) => {
  const { name, previousName } = input.parse(await readJson(request));
  return Response.json(await renameTag(await routeId(context), name, previousName));
});
