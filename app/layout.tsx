import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "旅帳",
  description: "記錄旅程公款與個人代墊，依實際參與的人分攤每一筆支出。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant">
      <head>
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=2" />
        <link rel="icon" type="image/png" sizes="32x32" href="/roamfund-32.png" />
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        <meta name="application-name" content="旅帳" />
        <meta name="apple-mobile-web-app-title" content="旅帳" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#154536" />
      </head>
      <body>{children}</body>
    </html>
  );
}
