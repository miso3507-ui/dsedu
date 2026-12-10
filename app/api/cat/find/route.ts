import { connection, NextResponse } from "next/server";
import { cleanNickname, GAME_MAX_MS, type CatGame } from "@/lib/cat";
import { broadcastCatGame, CAT_COLUMNS, readCatGame } from "@/lib/cat-server";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 고양이를 찾았다! 이번 판에서 처음 온 한 사람만 인정한다 (DB가 한 번만 바꿔 준다).
export async function POST(req: Request) {
  await connection();
  const body = (await req.json().catch(() => null)) as { round?: unknown; nickname?: unknown } | null;
  const nickname = cleanNickname(body?.nickname);
  const round = body?.round;
  if (!nickname || typeof round !== "string" || !UUID.test(round)) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  try {
    const { data, error } = await getServerSupabase()
      .from("cat_game")
      .update({ status: "found", winner: nickname, found_at: new Date().toISOString() })
      .eq("id", 1)
      .eq("round", round)
      .eq("status", "playing")
      .gte("started_at", new Date(Date.now() - GAME_MAX_MS).toISOString())
      .select(CAT_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      await broadcastCatGame(data as CatGame);
      return NextResponse.json({ won: true, game: data });
    }
    const game = await readCatGame();
    return NextResponse.json({ won: false, game });
  } catch (err) {
    console.error("[api/cat/find]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
