/**
 * An editor API route that does its own authorization instead of using the owner
 * session. site/editor.ts lists them; every other path stays behind the session check.
 */
export type OwnAuthRoute = {
  /** Matched exactly. */
  path: `/api/integrations/${string}`;
  authorize: (request: Request) => boolean | Promise<boolean>;
};

/** Whether a listed route accepts the request; undefined when the path is not listed. */
export async function ownAuthorization(
  routes: OwnAuthRoute[],
  pathname: string,
  request: Request,
): Promise<boolean | undefined> {
  const route = routes.find(({ path }) => path === pathname);
  if (!route) return undefined;
  try {
    return (await route.authorize(request)) === true;
  } catch {
    return false;
  }
}
