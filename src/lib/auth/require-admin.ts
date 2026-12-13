import { redirect } from "next/navigation";
import { hasAdminRole } from "@/lib/auth/admin";
import { getAdminLoginPath } from "@/lib/auth/return-path";
import { getAuthenticatedAdmin, type AdminUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/d1";

export type AdminSession = Readonly<{
  db: D1Database;
  user: AdminUser;
}>;

export async function requireAdminSession(
  returnTo = "/admin",
): Promise<AdminSession> {
  const user = await getAuthenticatedAdmin();

  if (!user) {
    redirect(getAdminLoginPath(returnTo));
  }

  if (!hasAdminRole(user)) {
    redirect(getAdminLoginPath(returnTo, "unauthorized"));
  }

  const db = await getDb();
  return { db, user };
}
