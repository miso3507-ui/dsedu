"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getNickname } from "@/lib/storage";

/** 별명이 없으면 ① 입장으로 돌려보낸다. 확인 전에는 null. */
export function useRequiredNickname(): string | null {
  const router = useRouter();
  const [nickname, setNickname] = useState<string | null>(null);

  useEffect(() => {
    const saved = getNickname();
    if (!saved) {
      router.replace("/");
      return;
    }
    // localStorage는 브라우저에서만 읽을 수 있어서 마운트 뒤에 상태로 옮긴다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNickname(saved);
  }, [router]);

  return nickname;
}
