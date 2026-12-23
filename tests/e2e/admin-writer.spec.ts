import { expect, test } from "@playwright/test";

test("guest writer access returns to the requested writer after login", async ({
  page,
}) => {
  await page.goto("/write");

  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fwrite$/);
  await expect(page.locator('input[name="returnTo"]')).toHaveValue("/write");
});

test("login rejects an external return path", async ({ page }) => {
  await page.goto("/admin/login?next=https%3A%2F%2Fexample.com");

  await expect(page.locator('input[name="returnTo"]')).toHaveValue("/");
});

test("legacy post writer routes forward to the inline writer", async ({
  page,
}) => {
  await page.goto("/admin/posts/new");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fwrite$/);

  await page.goto("/admin/posts/10000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(
    /\/admin\/login\?next=%2Fwrite%2F10000000-0000-4000-8000-000000000001$/,
  );
});

test("guest hypothesis writer access returns to the requested writer after login", async ({
  page,
}) => {
  await page.goto("/write/hypothesis");

  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fwrite%2Fhypothesis$/);
  await expect(page.locator('input[name="returnTo"]')).toHaveValue(
    "/write/hypothesis",
  );
});

test("legacy hypothesis admin routes forward to the inline writer", async ({
  page,
}) => {
  await page.goto("/admin/hypotheses/new");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fwrite%2Fhypothesis$/);

  await page.goto("/admin/hypotheses/10000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(
    /\/admin\/login\?next=%2Fwrite%2Fhypothesis%2F10000000-0000-4000-8000-000000000001$/,
  );
});

test("legacy hypothesis admin list forwards to the public list", async ({
  page,
}) => {
  await page.goto("/admin/hypotheses");

  await expect(page).toHaveURL(/\/hypotheses$/);
});

test("admin root requires an authenticated admin", async ({ page }) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("link", { name: "새 글 작성" })).toHaveCount(0);
});

test("admin status endpoint treats a missing session as a guest", async ({
  request,
}) => {
  const response = await request.get("/api/auth/admin-status");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await expect(response.json()).resolves.toEqual({ isAdmin: false });
});
