import type { CDNInvalidationHandler } from "@opennextjs/aws/types/overrides.js";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { SAVED_PAGES_TAG } from "./saved-pages";

async function purgeSavedPages(): Promise<void> {
  const { ctx } = getCloudflareContext();

  if (!ctx.cache) {
    throw new Error(
      "Saved pages could not be purged. Check that cache.enabled is true in wrangler.jsonc.",
    );
  }

  const result = await ctx.cache.purge({ tags: [SAVED_PAGES_TAG] });

  if (!result.success) {
    throw new Error(
      `Saved pages could not be purged. errors=${JSON.stringify(result.errors)}`,
    );
  }
}

export const savedPagesPurge: CDNInvalidationHandler = {
  name: "saved-pages-purge",
  invalidatePaths: purgeSavedPages,
  invalidateTags: purgeSavedPages,
};
