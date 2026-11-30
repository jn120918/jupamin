import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// 덱과 같은 글꼴: 제목 페이퍼로지, 숫자 원티드 산스(숫자·영문·단위만), 게임 표시 갈무리(픽셀), 본문 프리텐다드
const pretendard = localFont({
  src: "../fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});
const paperlogy = localFont({
  src: "../fonts/Paperlogy-8ExtraBold.woff",
  variable: "--font-paperlogy",
  weight: "800",
  display: "swap",
});
const wanted = localFont({
  src: "../fonts/WantedSans-ExtraBlack.sub.woff",
  variable: "--font-wanted",
  weight: "900",
  display: "swap",
});
const galmuri = localFont({
  src: "../fonts/Galmuri11-Bold.sub.woff",
  variable: "--font-galmuri",
  weight: "700",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://jupamin.vercel.app"),
  title: "줍파민 — 서울의 밤을 줍는 도파민",
  description: "청년이 게임처럼 밤 쓰레기를 줍고, 치운 칸이 반딧불처럼 켜지는 서비스",
  openGraph: { type: "website", locale: "ko_KR", siteName: "줍파민", title: "서울의 밤을 줍는 도파민, 줍파민", description: "쓰레기 줍고, 줍깨비 잡고, 깜깜한 골목에 불 켜기!" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0F1522",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${pretendard.variable} ${paperlogy.variable} ${wanted.variable} ${galmuri.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-ink font-sans text-on-dark">{children}</body>
    </html>
  );
}
