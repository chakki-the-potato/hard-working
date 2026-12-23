import { expect, test } from "@playwright/test";

async function mockAdminStatus(
  page: Parameters<Parameters<typeof test>[1]>[0]["page"],
  isAdmin: boolean,
): Promise<void> {
  await page.route("**/api/auth/admin-status", async (route) => {
    await route.fulfill({
      body: JSON.stringify({ isAdmin }),
      contentType: "application/json",
      status: 200,
    });
  });
}

test("public shell keeps the legacy desktop structure", async ({ page }) => {
  await mockAdminStatus(page, false);
  await page.goto("/");

  await expect(page.locator(".qt-header")).toBeVisible();
  await expect(page.locator(".qt-logo-name")).toHaveText("Hard_Working");
  await expect(page.locator(".qt-nav")).toBeVisible();
  await expect(
    page.locator(".qt-nav").getByRole("link", { name: "Hypotheses" }),
  ).toHaveAttribute("href", "/hypotheses");
  await expect(page.locator(".qt-search")).toBeVisible();
  await expect(page.locator(".qt-page")).toBeVisible();
  await expect(page.locator(".qt-footer")).toBeVisible();
  await expect(page.locator(".qt-footer-social a")).toHaveCount(5);
  await expect(page.locator("[data-admin-action]")).toHaveCount(0);
});

test("mobile visitors reach every section from the menu", async ({ page }) => {
  await mockAdminStatus(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.locator(".qt-header")).toBeVisible();
  await expect(page.locator(".qt-nav")).toBeHidden();
  await expect(page.locator(".qt-search")).toBeHidden();
  await expect(page.locator(".qt-search-mobile")).toBeVisible();
  await expect(page.locator("[data-admin-action]")).toHaveCount(0);
  await expect(page.locator(".qt-footer")).toBeVisible();

  const menu = page.locator(".qt-menu");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "메뉴" }).click();
  await expect(menu.getByRole("link")).toHaveText([
    "Programming",
    "Design",
    "Thinking",
    "Works",
    "Ideas",
    "Hypotheses",
    "소개",
  ]);

  await menu.getByRole("link", { name: "Ideas" }).click();
  await expect(page).toHaveURL(/\/ideas$/);
  await expect(menu).toBeHidden();
});

for (const path of ["/", "/projects", "/about", "/posts/category/programming"]) {
  test(`${path} keeps readable text at 12px or larger on phones`, async ({
    page,
  }) => {
    await mockAdminStatus(page, false);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);

    const smallTexts = await page.evaluate((minimumSize) => {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      const found: string[] = [];

      while (walker.nextNode()) {
        const text = walker.currentNode.textContent?.trim() ?? "";
        const parent = walker.currentNode.parentElement;

        if (
          !text ||
          !parent ||
          parent.closest("script, style, [aria-hidden='true']") ||
          !parent.checkVisibility()
        ) {
          continue;
        }

        const size = Number.parseFloat(getComputedStyle(parent).fontSize);

        if (size < minimumSize) {
          found.push(`${size}px ${parent.className} ${text.slice(0, 24)}`);
        }
      }

      return found;
    }, 12);

    expect(smallTexts).toEqual([]);
  });
}

test("authenticated visitors get the homepage write action", async ({
  page,
}) => {
  await mockAdminStatus(page, true);
  await page.goto("/");

  const writeAction = page.getByRole("link", { name: "콘텐츠 작성" });

  await expect(writeAction).toHaveText("작성");
  await expect(writeAction).toHaveAttribute("href", "/write");
});
