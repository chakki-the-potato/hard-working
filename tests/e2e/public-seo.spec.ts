import { expect, type Page, test } from "@playwright/test";

const SHARED_PAGES = [
  { path: "/about", title: "소개 | Hard_Working" },
  { path: "/projects", title: "Projects | Hard_Working" },
  { path: "/ideas", title: "Ideas | Hard_Working" },
  { path: "/page/2", title: "글 아카이브 | Hard_Working" },
  {
    path: "/posts/category/programming",
    title: "Programming 글 | Hard_Working",
  },
  { path: "/tags/git", title: "#git | Hard_Working" },
] as const;

type ShareInfo = Readonly<{
  canonicalPath: string;
  image: string;
  openGraphPath: string;
  openGraphTitle: string;
  twitterCard: string;
  twitterImage: string;
  twitterTitle: string;
}>;

async function readShareInfo(page: Page): Promise<ShareInfo> {
  const read = async (selector: string, attribute: string): Promise<string> =>
    (await page.locator(selector).first().getAttribute(attribute)) ?? "";
  const readMeta = (key: string): Promise<string> =>
    read(`meta[property="${key}"], meta[name="${key}"]`, "content");

  return {
    canonicalPath: new URL(await read('link[rel="canonical"]', "href"))
      .pathname,
    image: await readMeta("og:image"),
    openGraphPath: new URL(await readMeta("og:url")).pathname,
    openGraphTitle: await readMeta("og:title"),
    twitterCard: await readMeta("twitter:card"),
    twitterImage: await readMeta("twitter:image"),
    twitterTitle: await readMeta("twitter:title"),
  };
}

test("home exposes the legacy metadata contract", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Hard_Working — 개발 공부 기록");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "학습·포트폴리오·생각·가치관을 한 곳에 쌓는 개인 블로그.",
  );
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  expect(canonical).not.toBeNull();
  expect(new URL(canonical ?? "http://invalid").pathname).toBe("/");
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "website",
  );
  const openGraphUrl = await page
    .locator('meta[property="og:url"]')
    .getAttribute("content");
  expect(openGraphUrl).not.toBeNull();
  expect(new URL(openGraphUrl ?? "http://invalid").pathname).toBe("/");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
});

for (const { path, title } of SHARED_PAGES) {
  test(`${path} shares its own title, address, and image`, async ({ page }) => {
    await page.goto(path);

    const info = await readShareInfo(page);

    expect(info).toMatchObject({
      canonicalPath: path,
      openGraphPath: path,
      openGraphTitle: title,
      twitterCard: "summary_large_image",
      twitterTitle: title,
    });
    expect(info.image).not.toBe("");
    expect(info.twitterImage).toBe(info.image);
  });
}

test("an article shares its own title, address, and image", async ({
  page,
  request,
}) => {
  const searchResponse = await request.get("/api/search.json");
  const items = (await searchResponse.json()) as readonly {
    path: string;
    title: string;
  }[];
  const post = items.find((item) => item.path.startsWith("/posts/"));
  expect(post).toBeDefined();
  await page.goto(post?.path ?? "/");

  const info = await readShareInfo(page);

  expect(info).toMatchObject({
    canonicalPath: post?.path,
    openGraphPath: post?.path,
    openGraphTitle: post?.title,
    twitterCard: "summary_large_image",
    twitterTitle: post?.title,
  });
  expect(info.twitterImage).toBe(info.image);

  const image = await request.get(new URL(info.image).pathname);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
});

test("RSS and sitemap cover all current public output", async ({ request }) => {
  const searchResponse = await request.get("/api/search.json");
  const items = (await searchResponse.json()) as readonly { path: string }[];
  const posts = items.filter((item) => item.path.startsWith("/posts/"));
  const rssResponse = await request.get("/rss.xml");
  const rss = await rssResponse.text();
  const sitemapResponse = await request.get("/sitemap.xml");
  const sitemap = await sitemapResponse.text();

  expect(rssResponse.headers()["content-type"]).toContain(
    "application/rss+xml",
  );
  expect(rss.match(/<item>/g)?.length ?? 0).toBe(posts.length);
  expect(sitemap).toContain("<loc>");
  expect(sitemap).toContain("/ideas/works</loc>");
  expect(sitemap).toContain("/projects</loc>");
});

test("home head carries the ownership marks for Google and Naver", async ({
  request,
}) => {
  const html = await (await request.get("/")).text();
  const head = html.slice(0, html.indexOf("</head>"));

  for (const name of ["google-site-verification", "naver-site-verification"]) {
    expect(head).toMatch(new RegExp(`<meta name="${name}" content="[^"]+"`));
  }
});

test("robots.txt lets crawlers in and names the sitemap", async ({
  request,
}) => {
  const response = await request.get("/robots.txt");
  const robots = await response.text();

  expect(response.status()).toBe(200);
  expect(robots).toMatch(/^Allow: \/$/m);
  expect(robots).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
});

test("404 search action and legacy base redirect remain available", async ({
  page,
  request,
}) => {
  const redirect = await request.get("/Hard_Working", {
    maxRedirects: 0,
  });

  expect(redirect.status()).toBe(308);
  expect(redirect.headers().location).toBe("/");

  for (const path of ["/posts/public-seo-missing", "/public-seo-missing"]) {
    const response = await page.goto(path);

    expect(response?.status()).toBe(404);
    await expect(
      page.locator(".qt-404-actions [data-cmdk-trigger]"),
    ).toBeVisible();
  }
});
