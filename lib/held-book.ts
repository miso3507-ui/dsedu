"use client";

import type { Held } from "@/components/CafeLibrary";

// 라이브러리·만화방에서 빌린 책. 층·건물·마을을 옮겨도 들고 다닌다.
// 이 탭(sessionStorage)에만 두고 서버로 보내지 않는다. 앱을 닫으면 자동으로 반납된다.
const BOOK_KEY = "dsd.heldBook";

export function loadBook(): Held | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(BOOK_KEY) ?? "null");
    return v && v.kind === "book" && typeof v.color === "string" ? { kind: "book", color: v.color } : null;
  } catch {
    return null;
  }
}

export function saveBook(held: Held | null) {
  try {
    if (held?.kind === "book") sessionStorage.setItem(BOOK_KEY, JSON.stringify(held));
    else sessionStorage.removeItem(BOOK_KEY);
  } catch {
    /* 저장 못 해도 이 화면에서는 계속 들고 있다 */
  }
}
