import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { cleanNote, isNoteSpace, noteMax } from "@/lib/room-notes";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 전용: 칠판 한마디·마을 입구 플래카드 쓰기. 빈 글이면 지운다.
export async function PUT(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { space?: unknown; message?: unknown } | null;
  const space = body?.space;
  if (!isNoteSpace(space)) return NextResponse.json({ error: "쓸 수 있는 자리가 아니에요" }, { status: 400 });
  const max = noteMax(space);
  const message = cleanNote(body?.message, max);
  if (message === null) return NextResponse.json({ error: `${max}자까지 쓸 수 있어요` }, { status: 400 });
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
