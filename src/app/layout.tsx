import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const sCoreDream = localFont({
  src: [
    {
      path: "./fonts/SCDream4-Regular.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/SCDream5-Medium.otf",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/SCDream6-Bold.otf",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-score-dream",
});

export const metadata: Metadata = {
  title: "MOAKIT SCHOOL+ | 플로리스트 직업체험",
  description:
    "학교 사진에서 공간을 고르고 직접 꾸민 정원을 테라리움으로 만드는 진로체험",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={sCoreDream.variable}>
      <body>{children}</body>
    </html>
  );
}
