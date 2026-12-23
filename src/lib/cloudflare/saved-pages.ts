export const SAVED_PAGES_TAG = "public-pages";

const PRIVATE_PATHS = ["/admin", "/write"] as const;
const SAVE_AT_CLOUDFLARE =
  "public, max-age=3600, stale-while-revalidate=604800";
const NEVER_SAVE = "no-store";

function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

function hasCookie(request: Request, name: string): boolean {
  return (request.headers.get("Cookie") ?? "")
    .split(";")
    .some((cookie) => cookie.trim().startsWith(`${name}=`));
}

function isSameForEveryVisitor(
  request: Request,
  response: Response,
  adminCookieName: string,
): boolean {
  return (
    request.method === "GET" &&
    response.status === 200 &&
    !response.headers.has("Set-Cookie") &&
    !hasCookie(request, adminCookieName) &&
    !isPrivatePath(new URL(request.url).pathname)
  );
}

export function withSavedPageHeaders(
  request: Request,
  response: Response,
  adminCookieName: string,
): Response {
  const result = new Response(response.body, response);

  if (!isSameForEveryVisitor(request, response, adminCookieName)) {
    result.headers.set("Cloudflare-CDN-Cache-Control", NEVER_SAVE);
    return result;
  }

  result.headers.set("Cloudflare-CDN-Cache-Control", SAVE_AT_CLOUDFLARE);
  result.headers.set("Cache-Tag", SAVED_PAGES_TAG);
  result.headers.append("Vary", "Cookie");
  return result;
}
