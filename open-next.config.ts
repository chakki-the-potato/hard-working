import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import { savedPagesPurge } from "./src/lib/cloudflare/saved-pages-purge";

export default defineCloudflareConfig({
  cachePurge: savedPagesPurge,
});
