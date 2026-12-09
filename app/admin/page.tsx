import type { Metadata } from "next";
import AdminClient from "./AdminClient";

export const metadata: Metadata = {
  title: "관리자 · 대신동",
  robots: { index: false, follow: false },
};

// 관리자 모드: 교육 추가·고치기. 비밀번호 확인은 서버(API Route)에서 한다.
export default function AdminPage() {
  return <AdminClient />;
}
