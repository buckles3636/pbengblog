import { readJson } from "../../../../../lib/http";
import { ideasMoved, listIdeas, writeIdea } from "../../../../../lib/ideas";
import { ownerRoute } from "../../../lib/route";

export const GET = ownerRoute(async () => ideasMoved() ?? Response.json(await listIdeas()));

export const POST = ownerRoute(
  async (request) =>
    ideasMoved() ?? Response.json(await writeIdea(await readJson(request)), { status: 201 }),
);
