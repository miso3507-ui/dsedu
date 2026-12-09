"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAvatar, getNickname, type Avatar } from "@/lib/storage";

export type Me = { nickname: string; avatar: Avatar };

/** 별명이 없으면 ① 입장으로 돌려보낸다. 확인 전에는 null. */
export function useMe(): Me | null {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const saved = getNickname();
    if (!saved) {
      router.replace("/");
      return;
    }
    // localStorage는 브라우저에서만 읽을 수 있어서 마운트 뒤에 상태로 옮긴다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMe({ nickname: saved, avatar: getAvatar() });
  }, [router]);

  return me;
}
