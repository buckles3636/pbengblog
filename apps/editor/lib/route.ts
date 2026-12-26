import { z } from "zod";
import { guard } from "../../../lib/auth";
import { HttpError } from "../../../lib/http";
import { apiError } from "../api-error";

/** An API route for the signed-in owner. Checks proxy key, session and origin before `handle`. */
export function ownerRoute<Context>(
  handle: (request: Request, context: Context) => Promise<Response>,
) {
  return async (request: Request, context: Context) => {
    const denied = await guard(request);
    if (denied) return denied;
    try {
      return await handle(request, context);
    } catch (error) {
      return apiError(error);
    }
  };
}

export type IdContext = { params: Promise<{ id: string }> };

/** The id in the address of an [id] route. */
export async function routeId({ params }: IdContext) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw new HttpError(400, "Invalid ID");
  return id.data;
}
