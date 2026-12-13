import type { Metadata } from "next";
import { getSafeReturnPath } from "@/lib/auth/return-path";
import { signInWithPassword } from "./actions";

export const metadata: Metadata = {
  title: "관리자 로그인",
};

type LoginPageProps = Readonly<{
  searchParams: Promise<{
    error?: string;
    next?: string;
  }>;
}>;

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  invalid_credentials: "비밀번호를 확인해 주세요.",
  unauthorized: "관리자 권한이 필요합니다.",
  not_configured: "관리자 비밀번호가 아직 설정되지 않았습니다.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next } = await searchParams;
  const errorMessage = error ? ERROR_MESSAGES[error] : undefined;
  const returnTo = getSafeReturnPath(next);

  return (
    <main className="shell">
      <section className="panel">
        <p className="eyebrow">Admin access</p>
        <h1>관리자 로그인.</h1>
        <p className="description">
          관리자 비밀번호를 입력해 글과 가설 작성 화면에 들어갑니다.
        </p>

        {errorMessage ? (
          <p className="notice" data-tone="error">
            {errorMessage}
          </p>
        ) : null}

        <form action={signInWithPassword} className="form">
          <input name="returnTo" type="hidden" value={returnTo} />
          <label className="field" htmlFor="password">
            <span className="field-label">비밀번호</span>
            <input
              autoComplete="current-password"
              autoFocus
              className="field-input"
              id="password"
              maxLength={1024}
              name="password"
              required
              type="password"
            />
          </label>
          <button className="button" type="submit">
            로그인
          </button>
        </form>
      </section>
    </main>
  );
}
