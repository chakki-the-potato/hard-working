import type { PublicContentItem } from "@/lib/content/public-types";

const FEATURED_POST_PATHS: readonly string[] = [
  "/posts/works/blog-draft-bot/blog-draft-bot-system-overview",
  "/posts/works/idea-capture-bot/idea-bot-decision-scope-guardrail",
  "/posts/works/blog-draft-bot/blog-draft-bot-decision-platform-pivot",
];

type FeaturedPostSplit = Readonly<{
  archive: readonly PublicContentItem[];
  featured: readonly PublicContentItem[];
}>;

export function splitFeaturedPosts(
  posts: readonly PublicContentItem[],
): FeaturedPostSplit {
  return {
    archive: posts.filter((post) => !FEATURED_POST_PATHS.includes(post.path)),
    featured: FEATURED_POST_PATHS.flatMap((path) =>
      posts.filter((post) => post.path === path),
    ),
  };
}
