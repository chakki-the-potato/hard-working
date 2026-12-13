import { hasAdminRole } from "@/lib/auth/admin";
import type { AdminSession } from "@/lib/auth/require-admin";
import { getAuthenticatedAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db/d1";

export async function getOptionalAdminSession(): Promise<AdminSession | null> {
  try {
    const user = await getAuthenticatedAdmin();
    if (!user || !hasAdminRole(user)) {
      return null;
    }

    const db = await getDb();
    return { db, user };
  } catch (error) {
    console.warn("Optional admin session lookup failed", {
      operation: "get optional admin session",
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
