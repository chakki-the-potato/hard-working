import Image from "next/image";
import Link from "@/components/site/site-link";
import { SITE_NAME } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="qt-footer">
      <div className="qt-footer-inner">
        <div className="qt-footer-top">
          <div className="qt-footer-brand">
            <Link
              aria-label={SITE_NAME}
              className="qt-footer-logo-link"
              href="/"
            >
              <Image
                alt=""
                className="qt-footer-logo-img"
                height={44}
                src="/favicon.png"
                width={44}
              />
            </Link>
            <div className="qt-footer-brand-text">
              <Link className="qt-footer-name" href="/">
                {SITE_NAME}
              </Link>
              <p className="qt-footer-tagline">
                한 편씩, 천천히 쌓아 올리는 개발 노트.
              </p>
              <div className="qt-footer-social">
                <a
                  aria-label="LinkedIn"
                  href="https://www.linkedin.com/in/%EC%B0%AC%ED%9D%AC-%EC%9D%B4-49013a1a4/"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <svg aria-hidden="true" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                </a>
                <a
                  aria-label="GitHub"
                  href="https://github.com/chakki-the-potato"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <svg aria-hidden="true" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.4 3-.405 1.02.005 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                  </svg>
                </a>
                <a
                  aria-label="Instagram"
                  href="https://www.instagram.com/youve.hit_the_limit/"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <svg aria-hidden="true" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
                  </svg>
                </a>
                <a
                  aria-label="Threads"
                  href="https://www.threads.com/@youve.hit_the_limit?hl=ko"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <svg aria-hidden="true" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M17.751 11.1c-.088-.042-.177-.083-.268-.122-.158-2.913-1.749-4.581-4.421-4.598h-.036c-1.598 0-2.927.682-3.745 1.924l1.47 1.008c.611-.927 1.569-1.124 2.276-1.124h.024c.88.006 1.545.262 1.976.762.314.364.523.868.626 1.503-.776-.132-1.616-.173-2.514-.122-2.529.146-4.156 1.62-4.046 3.669.055 1.039.572 1.933 1.455 2.516.747.493 1.71.734 2.71.68 1.321-.073 2.358-.578 3.082-1.5.55-.7.898-1.607 1.052-2.751.633.382 1.103.884 1.362 1.488.441 1.027.467 2.715-.908 4.088-1.205 1.204-2.654 1.725-4.846 1.741-2.43-.018-4.268-.796-5.464-2.314C6.323 16.617 5.751 14.74 5.73 12c.021-2.74.593-4.617 1.706-6.044C8.632 4.438 10.47 3.66 12.9 3.642c2.448.018 4.317.8 5.555 2.323.607.749 1.064 1.69 1.365 2.79l1.799-.49c-.366-1.355-.943-2.523-1.728-3.494C18.336 2.795 16.038 1.811 13.084 1.79h-.012c-2.948.02-5.22 1.008-6.756 2.937C4.92 6.443 4.21 8.752 4.187 12v.014c.022 3.246.732 5.555 2.13 7.273 1.535 1.929 3.808 2.917 6.756 2.938h.012c2.622-.018 4.471-.706 5.994-2.231 1.992-1.989 1.932-4.483 1.275-6.014-.471-1.099-1.371-1.99-2.603-2.578zM12.95 14.99c-1.107.062-2.257-.434-2.314-1.503-.042-.793.563-1.677 2.383-1.782.208-.012.413-.018.613-.018.661 0 1.275.064 1.834.187-.208 2.609-1.434 3.057-2.516 3.116z" />
                  </svg>
                </a>
                <a aria-label="Email" href="mailto:chanhee2468@gmail.com">
                  <svg
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.75"
                    viewBox="0 0 24 24"
                  >
                    <rect height="16" rx="2" width="20" x="2" y="4" />
                    <path d="m22 7-10 5L2 7" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          <div className="qt-footer-cols">
            <div className="qt-footer-col">
              <span className="qt-footer-label">SECTIONS</span>
              <Link href="/posts/category/programming">Programming</Link>
              <Link href="/posts/category/thinking">Thinking</Link>
              <Link href="/posts/category/design">Design</Link>
              <Link href="/posts/category/works">Works</Link>
              <Link href="/ideas">Ideas</Link>
              <Link href="/hypotheses">Hypotheses</Link>
            </div>
            <div className="qt-footer-col">
              <span className="qt-footer-label">META</span>
              <Link href="/about">About</Link>
              <Link href="/rss.xml">RSS</Link>
              <Link href="/search">Search</Link>
            </div>
          </div>
        </div>

        <div className="qt-footer-bottom">
          <span>
            © {new Date().getFullYear()} HARD_WORKING. ALL NOTES, NO NOISE.
          </span>
          <span>BUILT WITH NEXT.JS ─ CONTENT ON SUPABASE</span>
        </div>
      </div>
    </footer>
  );
}
