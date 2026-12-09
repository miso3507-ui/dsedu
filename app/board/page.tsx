import type { Metadata } from "next";
import BoardClient from "./BoardClient";

export const metadata: Metadata = {
  title: "모두 보기 · 대신동",
  robots: { index: false, follow: false },
};

// 모두 보기 전광판: PC·TV 큰 화면에 띄워 두는 보기 전용 화면. 캐릭터 없이 들어온 사람들만 보여 준다.
export default function BoardPage() {
  return <BoardClient />;
}
