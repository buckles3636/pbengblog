import { readJson } from "../../../../../../../lib/http";
import { publishPost } from "../../../../../../../lib/posts";
import { versionSchema } from "../../../../../../../shared/article-schema";
import { ownerRoute, routeId, type IdContext } from "../../../../../lib/route";

export const POST = ownerRoute<IdContext>(async (request, context) => {
  const { version } = versionSchema.parse(await readJson(request));
  return Response.json(await publishPost(await routeId(context), version));
});
