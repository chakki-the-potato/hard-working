import { expect, test } from "@playwright/test";

test("home keeps the legacy hero, content, ideas, and sidebar structure", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.locator(".qt-hero")).toBeVisible();
  await expect(page.locator(".qt-home-shell")).toBeVisible();
  await expect(page.locator(".qt-featured-wrap")).toBeVisible();
  await expect(page.locator(".qt-strip").first()).toBeVisible();
  await expect(page.locator(".qt-home-aside")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();

  await expect(page.locator(".qt-hero")).toBeVisible();
  await expect(page.locator(".qt-home-shell")).toBeVisible();
  await expect(page.locator(".qt-home-aside")).toBeVisible();
});

test("featured posts stay out of the archive and keep their own numbers", async ({
  page,
}) => {
  await page.goto("/");

  const featured = await page
    .locator(".qt-feat-list > a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const homeArchive = await page
    .locator(".qt-archive-list > a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const featuredNumber = await page
    .locator(".qt-feat-foot span")
    .first()
    .textContent();

  await page.goto("/page/2");

  const nextArchive = await page
    .locator(".qt-list-rows > a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const listed = [...featured, ...homeArchive, ...nextArchive];

  expect(featured).toHaveLength(3);
  expect(new Set(listed).size).toBe(listed.length);

  await page.goto(featured[0] ?? "/");
  await expect(page.locator(".qt-post-crumb")).toContainText(
    featuredNumber?.replace(/\s/g, "") ?? "",
  );
});

test("about page lists every project from the project index", async ({
  page,
}) => {
  await page.goto("/projects");

  const titles = await page.locator(".qt-project-card-title").allTextContents();

  await page.goto("/about");

  expect(titles.length).toBeGreaterThan(0);
  await expect(page.locator(".about-project-title")).toHaveText(titles);
});

test("category and tag pages keep the legacy list structure", async ({
  page,
}) => {
  await page.goto("/posts/category/programming");

  await expect(page.locator(".qt-list-hero")).toBeVisible();
  await expect(page.locator(".qt-list-body")).toBeVisible();

  await page.goto("/page/2");

  await expect(page.locator(".qt-list-hero")).toBeVisible();
  await expect(page.locator(".qt-list-row").first()).toBeVisible();
  await expect(page.locator(".qt-list-row").first()).toBeVisible();

  await page.goto("/tags/git");

  await expect(page.locator(".qt-list-hero")).toBeVisible();
  await expect(page.locator(".qt-list-body")).toBeVisible();
});

test("idea and project indexes keep their legacy list contracts", async ({
  page,
}) => {
  await page.goto("/ideas");

  await expect(page.locator(".qt-list-hero")).toBeVisible();
  await expect(page.locator(".qt-list-rows")).toBeVisible();

  await page.goto("/ideas/works");

  await expect(page.locator(".qt-project-group").first()).toBeVisible();

  await page.goto("/projects");

  await expect(page.locator(".qt-project-grid")).toBeVisible();
});

test("hypothesis index uses the shared list layout", async ({ page }) => {
  await page.goto("/hypotheses");

  await expect(page.locator(".qt-list-hero")).toBeVisible();
  await expect(page.locator(".qt-list-body")).toBeVisible();
  await expect(page.locator(".qt-list-thead")).toBeVisible();
  await expect(page.locator(".qt-list-aside")).toBeVisible();
  await expect(
    page.locator(".qt-tag-chips").getByRole("link", { name: "RUNNING" }),
  ).toHaveAttribute("href", "/hypotheses?status=running");
});
