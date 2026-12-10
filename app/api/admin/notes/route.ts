import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { cleanNote, isBoardSpace, NOTE_MAX } from "@/lib/room-notes";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 전용: 칠판 한마디 쓰기. 빈 글이면 칠판을 지운다.
export async function PUT(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { space?: unknown; message?: unknown } | null;
  const space = body?.space;
  if (!isBoardSpace(space)) return NextResponse.json({ error: "칠판이 있는 방이 아니에요" }, { status: 400 });
  const message = cleanNote(body?.message);
  if (message === null) return NextResponse.json({ error: `${NOTE_MAX}자까지 쓸 수 있어요` }, { status: 400 });
  try {
    const db = getServerSupabase().from("room_notes");
    const { error } = message
      ? await db.upsert({ space, message, updated_at: new Date().toISOString() })
      : await db.delete().eq("space", space);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/notes PUT]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
