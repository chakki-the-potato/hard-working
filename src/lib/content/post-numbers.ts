import type { PublicContentItem } from "@/lib/content/public-types";

export function numberPostsById(
  posts: readonly PublicContentItem[],
): ReadonlyMap<string, number> {
  return new Map(
    posts.map((post, index) => [post.id, posts.length - index]),
  );
}
