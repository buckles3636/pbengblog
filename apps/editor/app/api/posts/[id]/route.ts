import { HttpError, readJson } from "../../../../../../lib/http";
import { getPost, savePost } from "../../../../../../lib/posts";
import { ownerRoute, routeId, type IdContext } from "../../../../lib/route";

export const GET = ownerRoute<IdContext>(async (_request, context) => {
  const post = await getPost(await routeId(context));
  if (!post) throw new HttpError(404, "Not found");
  return Response.json(post);
});

export const PUT = ownerRoute<IdContext>(async (request, context) =>
  Response.json(await savePost(await routeId(context), await readJson(request))),
);
