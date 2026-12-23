import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentList } from "@/components/site/content-list";
import { splitFeaturedPosts } from "@/lib/content/featured-posts";
import { paginate } from "@/lib/content/pagination";
import { numberPostsById } from "@/lib/content/post-numbers";
import { listPublishedPosts } from "@/lib/content/public-queries";
import { POSTS_PER_PAGE } from "@/lib/site";

type ArchivePageProps = Readonly<{
  params: Promise<{ page: string }>;
}>;

export const metadata: Metadata = {
  title: "글 아카이브",
  description: "Hard_Working의 모든 기록.",
};

export default async function ArchivePage({ params }: ArchivePageProps) {
  const { page } = await params;
  const pageNumber = Number(page);
  const posts = await listPublishedPosts();
  const { archive } = splitFeaturedPosts(posts);
  const result = paginate(archive, pageNumber, POSTS_PER_PAGE);

  if (!result || pageNumber === 1) {
    notFound();
  }

  return (
    <ContentList
      currentPage={result.currentPage}
      items={result.items}
      kicker="// ARCHIVE"
      numberById={numberPostsById(posts)}
      pageHref={(targetPage) => (targetPage === 1 ? "/" : `/page/${targetPage}`)}
      title="모든 기록"
      totalCount={archive.length}
      totalPages={result.totalPages}
    />
  );
}
