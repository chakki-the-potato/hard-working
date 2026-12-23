import assert from "node:assert/strict";
import test from "node:test";
import { withSavedPageHeaders } from "../src/lib/cloudflare/saved-pages.ts";

const ADMIN_COOKIE_NAME = "hw_admin_session";
const BROWSER_RULE = "private, no-cache, no-store, max-age=0, must-revalidate";

function serve(path, { method = "GET", cookie, status = 200, headers } = {}) {
  const request = new Request(`https://example.com${path}`, {
    method,
    headers: cookie ? { Cookie: cookie } : {},
  });
  const response = new Response(status === 200 ? "page" : null, {
    status,
    headers: { "Cache-Control": BROWSER_RULE, Vary: "rsc", ...headers },
  });

  return withSavedPageHeaders(request, response, ADMIN_COOKIE_NAME).headers;
}

function assertNeverSaved(headers) {
  assert.equal(headers.get("Cloudflare-CDN-Cache-Control"), "no-store");
  assert.equal(headers.get("Cache-Tag"), null);
}

test("saves pages that look the same to every visitor", () => {
  for (const path of ["/", "/posts/a", "/hypotheses", "/writing-tips"]) {
    const headers = serve(path);

    assert.match(headers.get("Cloudflare-CDN-Cache-Control"), /max-age=3600/);
    assert.equal(headers.get("Cache-Tag"), "public-pages");
    assert.equal(headers.get("Vary"), "rsc, Cookie");
    assert.equal(headers.get("Cache-Control"), BROWSER_RULE);
  }
});

test("never saves what a signed-in admin sees", () => {
  assertNeverSaved(serve("/", { cookie: "hw_admin_session=token" }));
  assertNeverSaved(serve("/", { cookie: "theme=dark; hw_admin_session=token" }));
});

test("never saves admin and writing pages", () => {
  for (const path of ["/admin", "/admin/login", "/write", "/write/new"]) {
    assertNeverSaved(serve(path));
  }
});

test("never saves errors, redirects, form posts or new cookies", () => {
  for (const status of [307, 404, 500, 503]) {
    assertNeverSaved(serve("/", { status }));
  }

  assertNeverSaved(serve("/", { method: "POST" }));
  assertNeverSaved(serve("/", { headers: { "Set-Cookie": "a=b" } }));
});
