import { connection, NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import type { RoomNotes } from "@/lib/room-notes";

// 칠판 한마디 전체 (누구나 읽기). 표가 아직 없으면 빈 칠판으로 둔다.
export async function GET() {
  await connection();
  try {
    const { data, error } = await getServerSupabase().from("room_notes").select("space, message");
    if (error) throw error;
    const notes: RoomNotes = {};
    for (const r of data ?? []) notes[r.space] = r.message;
    return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/notes]", err);
    return NextResponse.json({ notes: {} }, { status: 500 });
  }
}
