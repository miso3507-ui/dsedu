import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Jua } from "next/font/google";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import "./globals.css";

// 한글 글꼴은 subset을 미리 받을 수 없어서 preload를 끈다.
const jua = Jua({
  weight: "400",
  variable: "--font-title",
  preload: false,
  display: "swap",
});

const gowun = Gowun_Dodum({
  weight: "400",
  variable: "--font-body",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: "대신동",
  description: "별명만 정하면 들어갈 수 있어요",
  appleWebApp: { capable: true, title: "대신동", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#BFE6F5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowun.variable}`}>
      <body>
        <div className="phone">{children}</div>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
