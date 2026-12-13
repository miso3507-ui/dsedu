import { NextResponse } from "next/server";
import { kstDateKey } from "@/lib/date";
import { addDaysKey, isLetterDate, isLetterDays, LETTER_MAX } from "@/lib/letters";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

type Body = {
  body?: unknown;
  days?: unknown;
  date?: unknown;
  subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
};

// 편지 부치기. 이름·연락처는 받지 않는다. 알림 주소는 있으면 도착 알림에만 쓴다.
export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => null)) as Body | null;
    const text = typeof b?.body === "string" ? b.body.trim() : "";
    if (!text || text.length > LETTER_MAX) return NextResponse.json({ error: "bad_body" }, { status: 400 });

    const sub = b?.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const auth = sub?.keys?.auth;
    const push =
      isText(endpoint, 2048) && endpoint.startsWith("https://") && isText(p256dh, 256) && isText(auth, 256)
        ? { endpoint, p256dh, auth }
        : { endpoint: null, p256dh: null, auth: null };

    // 받을 날: 1달·6개월·1년 뒤 중 하나, 또는 날짜 지정 (내일~2년 뒤)
    const writtenOn = kstDateKey(new Date());
    let deliverOn: string;
    if (isLetterDays(b?.days)) deliverOn = addDaysKey(writtenOn, b.days);
    else if (isLetterDate(b?.date, writtenOn)) deliverOn = b.date;
    else return NextResponse.json({ error: "bad_date" }, { status: 400 });
    const { data, error } = await getServerSupabase()
      .from("letters")
      .insert({ body: text, written_on: writtenOn, deliver_on: deliverOn, ...push })
      .select("id")
      .single();
    if (error) throw error;
    return NextResponse.json({ id: data.id, writtenOn, deliverOn });
  } catch (err) {
    console.error("[api/letters POST]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

// 편지 열기: 도착일(한국 날짜)이 된 편지만 내용을 준다.
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!UUID.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const { data, error } = await getServerSupabase()
      .from("letters")
      .select("body, written_on, deliver_on")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (data.deliver_on > kstDateKey(new Date())) return NextResponse.json({ error: "not_yet" }, { status: 403 });
    return NextResponse.json({ body: data.body, writtenOn: data.written_on, deliverOn: data.deliver_on });
  } catch (err) {
    console.error("[api/letters GET]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
