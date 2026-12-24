import type { Metadata } from "next";
import { HomeView } from "@/components/site/home-view";
import {
  getHomeViewData,
} from "@/lib/content/public-queries";
import { listPublicHypotheses } from "@/lib/hypotheses/public-queries";
import {
  POSTS_PER_PAGE,
  SITE_DESCRIPTION,
  SITE_TITLE,
} from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  verification: {
    google: "sSwPzNG-Zokeb-D08hkObyK8vAcd0orx3eptac_4Aeo",
    other: {
      "naver-site-verification": "5d15035e60ed6ab9ce44254c8885224929ba3c9c",
    },
  },
};

export default async function HomePage() {
  const [
    { posts, ideas, projects, categoryStats, tagStats, recentActivity },
    hypotheses,
  ] = await Promise.all([getHomeViewData(), listPublicHypotheses()]);

  return (
    <HomeView
      archiveCount={POSTS_PER_PAGE}
      categoryStats={categoryStats}
      hypotheses={hypotheses}
      ideas={ideas}
      posts={posts}
      projects={projects}
      recentActivity={recentActivity}
      tagStats={tagStats}
    />
  );
}
