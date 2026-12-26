import { readJson } from "../../../../../../lib/http";
import { deleteIdea, ideasMoved, writeIdea } from "../../../../../../lib/ideas";
import { versionSchema } from "../../../../../../shared/article-schema";
import { ownerRoute, routeId, type IdContext } from "../../../../lib/route";

export const PUT = ownerRoute<IdContext>(
  async (request, context) =>
    ideasMoved() ?? Response.json(await writeIdea(await readJson(request), await routeId(context))),
);

export const DELETE = ownerRoute<IdContext>(async (request, context) => {
  const moved = ideasMoved();
  if (moved) return moved;
  const { version } = versionSchema.parse(await readJson(request));
  await deleteIdea(await routeId(context), version);
  return Response.json({ ok: true });
});
