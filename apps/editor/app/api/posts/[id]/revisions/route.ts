import { revisions } from "../../../../../../../lib/posts";
import { ownerRoute, routeId, type IdContext } from "../../../../../lib/route";

export const GET = ownerRoute<IdContext>(async (_request, context) =>
  Response.json(await revisions(await routeId(context))),
);
