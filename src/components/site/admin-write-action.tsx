"use client";

import Link from "next/link";
import { useAdminStatus } from "@/components/site/admin-status-provider";

export function AdminWriteAction() {
  const { isAdmin } = useAdminStatus();

  if (!isAdmin) {
    return null;
  }

  return (
    <Link
      aria-label="콘텐츠 작성"
      className="qt-subscribe"
      data-admin-action="write"
      href="/write"
    >
      작성
    </Link>
  );
}
