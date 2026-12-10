"use client";

import { useCallback, useEffect, useState } from "react";
import { EMPTY_LIVE, LIVE_CHANNEL, LIVE_EVENT, type LiveView } from "@/lib/live";
import { getVoterId } from "@/lib/storage";
import { getBrowserSupabase } from "@/lib/supabase/client";

/** 강의 도우미 상태: 처음에 한 번 읽고, 방송을 듣고, 30초마다 다시 읽는다 */
export function useLive() {
  const [view, setView] = useState<LiveView>(EMPTY_LIVE);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { view: LiveView };
      setView(json.view ?? EMPTY_LIVE);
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
      .channel(LIVE_CHANNEL)
      .on("broadcast", { event: LIVE_EVENT }, ({ payload }) => {
        const v = (payload as { view?: LiveView }).view;
        if (v) setView(v);
      })
      .subscribe();
    return () => {
      clearInterval(timer);
      sb.removeChannel(ch);
    };
  }, [load]);

  // 정답 자동 공개 시각이 되면 다시 읽는다 (서버가 그때 공개하고 모두에게 방송한다)
  const revealAt = view.ox?.status === "open" ? view.ox.revealAt : null;
  useEffect(() => {
    if (!revealAt) return;
    const wait = Math.max(0, new Date(revealAt).getTime() - Date.now()) + 300 + Math.random() * 700;
    const t = setTimeout(load, Math.min(wait, 2 * 60_000));
    return () => clearTimeout(t);
  }, [revealAt, load]);

  /** OX 고르기. 성공하면 true */
  const vote = useCallback(async (round: string, pick: boolean, nickname: string | null) => {
    try {
      const res = await fetch("/api/live/ox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ round, pick, voter: getVoterId(), nickname }),
      });
      if (!res.ok) return false;
      const json = (await res.json()) as { view?: LiveView };
      if (json.view) setView(json.view);
      return true;
    } catch {
      return false;
    }
  }, []);

  /** 질문 보내기. 실패하면 이유 글을 돌려준다 */
  const ask = useCallback(async (text: string, nickname: string | null): Promise<string | null> => {
    try {
      const res = await fetch("/api/live/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, nickname, voter: getVoterId() }),
      });
      if (res.ok) return null;
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return json.error && json.error !== "bad" ? json.error : "보내지 못했어요. 잠시 뒤 다시 해 주세요";
    } catch {
      return "보내지 못했어요. 인터넷 연결을 확인해 주세요";
    }
  }, []);

  return { view, vote, ask };
}
