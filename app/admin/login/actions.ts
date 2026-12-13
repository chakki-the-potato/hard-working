"use server";

import { redirect } from "next/navigation";
import { verifyPassword } from "@/lib/auth/password";
import {
  getAdminLoginPath,
  getSafeReturnPath,
} from "@/lib/auth/return-path";
import {
  clearAdminSessionCookie,
  createAdminSessionCookie,
} from "@/lib/auth/session";
import { getRuntimeSecret } from "@/lib/db/d1";

const MAX_PASSWORD_LENGTH = 1024;

export async function signInWithPassword(formData: FormData) {
  const passwordValue = formData.get("password");
  const returnTo = getSafeReturnPath(formData.get("returnTo"));

  if (typeof passwordValue !== "string") {
    redirect(getAdminLoginPath(returnTo, "invalid_credentials"));
  }

  const password = passwordValue;
  if (!password || password.length > MAX_PASSWORD_LENGTH) {
    redirect(getAdminLoginPath(returnTo, "invalid_credentials"));
  }

  const storedHash = await getRuntimeSecret("ADMIN_PASSWORD_HASH");
  const sessionSecret = await getRuntimeSecret("AUTH_SESSION_SECRET");

  if (!storedHash || !sessionSecret) {
    console.error("Admin auth secrets are missing", {
      hasPasswordHash: Boolean(storedHash),
      hasSessionSecret: Boolean(sessionSecret),
    });
    redirect(getAdminLoginPath(returnTo, "not_configured"));
  }

  const verified = await verifyPassword(password, storedHash);
  if (!verified) {
    console.warn("Admin password sign-in failed");
    redirect(getAdminLoginPath(returnTo, "invalid_credentials"));
  }

  await createAdminSessionCookie();
  redirect(returnTo);
}

export async function signOutAdmin() {
  await clearAdminSessionCookie();
  redirect("/");
}
