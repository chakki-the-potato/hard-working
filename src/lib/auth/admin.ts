import type { AdminUser } from "@/lib/auth/session";

export function hasAdminRole(user: AdminUser | null | undefined): boolean {
  return user?.role === "admin";
}
