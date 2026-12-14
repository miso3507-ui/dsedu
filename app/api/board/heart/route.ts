import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 공감 누르기·취소. 누른 쪽지는 기기에만 기억한다.
export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => null)) as { id?: unknown; on?: unknown } | null;
    const id = typeof b?.id === "string" ? b.id : "";
    if (!UUID.test(id) || typeof b?.on !== "boolean") return NextResponse.json({ error: "bad" }, { status: 400 });
    const { data, error } = await getServerSupabase().rpc("board_heart", { post_id: id, delta: b.on ? 1 : -1 });
    if (error) throw error;
    if (data === null) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ hearts: data });
  } catch (err) {
    console.error("[api/board/heart]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
