export const SITE_NAME = "Hard_Working";
export const SITE_TITLE = "Hard_Working — 개발 공부 기록";
export const SITE_DESCRIPTION =
  "학습·포트폴리오·생각·가치관을 한 곳에 쌓는 개인 블로그.";
export const POSTS_PER_PAGE = 12;

type ShareDefaults = Readonly<{
  images: Array<
    Readonly<{ alt: string; height: number; url: string; width: number }>
  >;
  locale: string;
  siteName: string;
}>;

export const SHARE_DEFAULTS: ShareDefaults = {
  images: [
    {
      alt: "세상은 넓고 내 자리는 있다. 이찬희의 블로그 Hard_Working",
      height: 630,
      url: "/images/share.png",
      width: 1200,
    },
  ],
  locale: "ko_KR",
  siteName: SITE_NAME,
};

export function getSiteUrl(): URL {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;

  return new URL(configuredUrl ?? "http://localhost:3000");
}
