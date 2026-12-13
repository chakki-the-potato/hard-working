import { getCloudflareContext } from "@opennextjs/cloudflare";

type RuntimeSecrets = Readonly<{
  ADMIN_PASSWORD_HASH?: string;
  AUTH_SESSION_SECRET?: string;
  APP_ENV?: string;
  NEXT_PUBLIC_SITE_URL?: string;
}>;

type ExtendedCloudflareEnv = CloudflareEnv & RuntimeSecrets;

export async function getRuntimeEnv(): Promise<ExtendedCloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as ExtendedCloudflareEnv;
}

export async function getDb(): Promise<D1Database> {
  const env = await getRuntimeEnv();

  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding (DB) is not available. Check wrangler.jsonc.",
    );
  }

  return env.DB;
}

export async function getRuntimeSecret(
  key: keyof RuntimeSecrets,
): Promise<string | undefined> {
  try {
    const env = await getRuntimeEnv();
    const fromCf = env[key];
    if (typeof fromCf === "string" && fromCf.length > 0) {
      return fromCf;
    }
  } catch {
    // Fallback to process.env outside Cloudflare runtime (e.g., unit tests)
  }

  const fromProcess = process.env[key];
  return typeof fromProcess === "string" && fromProcess.length > 0
    ? fromProcess
    : undefined;
}
