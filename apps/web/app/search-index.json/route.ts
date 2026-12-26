import { searchIndex } from "../../lib/projects";

export const dynamic = "force-static";

export function GET() {
  return Response.json(searchIndex());
}
