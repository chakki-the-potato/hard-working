import { NotFoundView } from "@/components/site/not-found-view";
import { PostListRow } from "@/components/site/post-list-row";
import { listPublishedPosts } from "@/lib/content/public-queries";

export default async function NotFoundPage() {
  const posts = await listPublishedPosts();
  const suggestions = posts.slice(0, 3);

  return (
    <NotFoundView>
      {suggestions.length > 0 ? (
        <section className="qt-404-related">
          <span className="qt-404-related-mono">// MAYBE YOU MEANT</span>
          {suggestions.map((post, index) => (
            <PostListRow
              item={post}
              key={post.id}
              number={posts.length - index}
            />
          ))}
        </section>
      ) : null}
    </NotFoundView>
  );
}
