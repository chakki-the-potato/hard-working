import { NextResponse } from "next/server";
import { hasAdminRole } from "@/lib/auth/admin";
import { getAuthenticatedAdmin } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
} as const;

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getAuthenticatedAdmin();
    return NextResponse.json(
      {
        isAdmin: Boolean(user && hasAdminRole(user)),
      },
      {
        headers: PRIVATE_NO_STORE_HEADERS,
      },
    );
  } catch (error) {
    console.warn("Admin status lookup failed", {
      operation: "get public admin status",
      message: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      {
        error: "admin_status_unavailable",
      },
      {
        headers: PRIVATE_NO_STORE_HEADERS,
        status: 503,
      },
    );
  }
}
