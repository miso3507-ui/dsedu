"use client";

import { useCallback, useEffect, useState } from "react";
import { CAT_CHANNEL, CAT_EVENT, visibleGame, type CatGame } from "@/lib/cat";
import { getBrowserSupabase } from "@/lib/supabase/client";

/** 고양이 찾기 놀이 상태: 처음에 한 번 읽고, 방송을 듣고, 30초마다 다시 읽는다 */
export function useCatGame() {
  const [game, setGame] = useState<CatGame | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/cat", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { game: CatGame | null };
      setGame(visibleGame(json.game));
    } catch {
      // 다음 차례에 다시 읽는다
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const timer = setInterval(load, 30_000);
    const sb = getBrowserSupabase();
    const ch = sb
      .channel(CAT_CHANNEL)
      .on("broadcast", { event: CAT_EVENT }, ({ payload }) => {
        setGame(visibleGame((payload as { game: CatGame | null }).game));
      })
      .subscribe();
    return () => {
      clearInterval(timer);
      sb.removeChannel(ch);
    };
  }, [load]);

  /** 찾았다! 처음이면 true */
  const claim = useCallback(async (round: string, nickname: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/cat/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ round, nickname }),
      });
      if (!res.ok) return false;
      const json = (await res.json()) as { won: boolean; game: CatGame | null };
      setGame(visibleGame(json.game));
      return json.won;
    } catch {
      return false;
    }
  }, []);

  return { game, claim };
}
