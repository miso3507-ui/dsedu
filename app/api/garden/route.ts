import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { kstDateKey } from "@/lib/date";
import { tooSoon } from "@/lib/board-server";

const VOTER = /^[A-Za-z0-9-]{8,64}$/;

// 모두의 화분: 물 준 수 읽기
export async function GET() {
  try {
    const { data, error } = await getServerSupabase().from("garden").select("waters").eq("id", 1).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ waters: (data as { waters: number } | null)?.waters ?? 0 });
  } catch (err) {
    console.error("[api/garden GET]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

// 물 주기: 한 기기 하루 한 번 (한국 날짜)
export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => null)) as { voter?: unknown } | null;
    const voter = typeof b?.voter === "string" ? b.voter : "";
    if (!VOTER.test(voter)) return NextResponse.json({ error: "bad" }, { status: 400 });
    if (tooSoon(req, "water")) return NextResponse.json({ error: "잠시 뒤에 다시 해 주세요" }, { status: 429 });
    const { data, error } = await getServerSupabase().rpc("garden_water", { p_voter: voter, p_day: kstDateKey(new Date()) });
    if (error) throw error;
    const r = data as { waters: number; added: boolean };
    return NextResponse.json({ waters: r.waters, added: r.added });
  } catch (err) {
    console.error("[api/garden POST]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
