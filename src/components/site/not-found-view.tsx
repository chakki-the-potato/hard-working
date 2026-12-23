import type { ReactNode } from "react";
import Link from "@/components/site/site-link";

type NotFoundViewProps = Readonly<{
  children?: ReactNode;
}>;

export function NotFoundView({ children }: NotFoundViewProps) {
  return (
    <main className="qt-404">
      <span className="qt-404-mono">
        // ERROR_404 ─ STATUS: NOT_FOUND
      </span>
      <h1 className="qt-404-num">
        4<span className="qt-404-zero">0</span>4
      </h1>
      <p className="qt-404-title">이 페이지는 아직 쓰이지 않았습니다.</p>
      <p className="qt-404-desc">
        URL이 바뀌었거나, 글이 삭제되었을 수 있어요. 홈으로 돌아가거나 검색을
        시도해 주세요.
      </p>
      <div className="qt-404-actions">
        <Link className="qt-404-btn-primary" href="/">
          홈으로
        </Link>
        <button
          className="qt-404-btn-ghost"
          data-cmdk-trigger
          type="button"
        >
          검색
          <span className="qt-404-key">⌘K</span>
        </button>
      </div>
      {children}
    </main>
  );
}
