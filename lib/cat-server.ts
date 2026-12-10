import "server-only";
import { CAT_CHANNEL, CAT_EVENT, type CatGame } from "@/lib/cat";
import { getServerSupabase } from "@/lib/supabase/server";

export const CAT_COLUMNS = "round, status, place, x, y, hint, started_at, winner, found_at";

/** 지금 놀이 (없으면 null) */
export async function readCatGame(): Promise<CatGame | null> {
  const { data, error } = await getServerSupabase().from("cat_game").select(CAT_COLUMNS).eq("id", 1).maybeSingle();
  if (error) throw error;
  return (data as CatGame | null) ?? null;
}

/** 마을·건물 안 모두에게 놀이 상태를 방송한다. 실패해도 화면이 30초마다 다시 읽으니 놀이는 이어진다 */
export async function broadcastCatGame(game: CatGame | null) {
  try {
    const ch = getServerSupabase().channel(CAT_CHANNEL);
    await ch.httpSend(CAT_EVENT, { game });
  } catch (err) {
    console.error("[cat] broadcast", err);
  }
}
