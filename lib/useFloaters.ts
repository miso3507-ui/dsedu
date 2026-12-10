"use client";

import { useCallback, useState } from "react";

export type Floater = { id: number; emoji: string; x: number };

let seq = 0;

/** 방 위로 둥실 떠오르는 이모지들. 2초 뒤 사라진다 (한 번에 최대 30개) */
export function useFloaters() {
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const pop = useCallback((emoji: string) => {
    seq += 1;
    const f = { id: seq, emoji, x: 12 + Math.random() * 76 };
    setFloaters((list) => [...list.slice(-29), f]);
    setTimeout(() => setFloaters((list) => list.filter((o) => o.id !== f.id)), 2000);
  }, []);
  return { floaters, pop };
}
