"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAvatar, getNickname, hasEnteredNow, type Avatar } from "@/lib/storage";

export type Me = { nickname: string; avatar: Avatar };

/** 별명이 없거나 이번에 앱을 열고 아직 별명을 확인하지 않았으면 ① 입장으로 보낸다. 확인 전에는 null. */
export function useMe(): Me | null {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const saved = getNickname();
    if (!saved || !hasEnteredNow()) {
      const here = window.location.pathname + window.location.search;
      router.replace(`/?next=${encodeURIComponent(here)}`);
      return;
    }
    // localStorage는 브라우저에서만 읽을 수 있어서 마운트 뒤에 상태로 옮긴다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMe({ nickname: saved, avatar: getAvatar() });
  }, [router]);

  return me;
}
