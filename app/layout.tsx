import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  getSiteUrl,
  SHARE_DEFAULTS,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "./" },
  icons: { icon: "/favicon.ico" },
  openGraph: { ...SHARE_DEFAULTS, type: "website", url: "./" },
  twitter: { card: "summary_large_image" },
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
