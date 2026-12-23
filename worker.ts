import openNextWorker from "./.open-next/worker.js";
import { ADMIN_SESSION_COOKIE_NAME } from "./src/lib/auth/session-cookie";
import { withSavedPageHeaders } from "./src/lib/cloudflare/saved-pages";

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const response = await openNextWorker.fetch(request, env, ctx);
    return withSavedPageHeaders(request, response, ADMIN_SESSION_COOKIE_NAME);
  },
} satisfies ExportedHandler<CloudflareEnv>;
