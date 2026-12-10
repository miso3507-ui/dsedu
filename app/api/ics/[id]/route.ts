import { connection, NextResponse } from "next/server";
import { BUILDING_NAMES } from "@/lib/buildings";
import { PUBLIC_COURSE_COLUMNS, type PublicCourse } from "@/lib/courses";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 20261211T000000Z */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** 일정 파일 글자: 쉼표·세미콜론·역슬래시·줄바꿈을 규칙대로 바꾼다 */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** 한 줄이 75바이트를 넘으면 접는다 (한글은 3바이트) */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

// 교육 하나를 휴대폰 캘린더에 넣는 일정 파일(.ics). 교육 코드는 넣지 않는다.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
  try {
    const { data, error } = await getServerSupabase()
      .from("courses")
      .select(PUBLIC_COURSE_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
    const c = data as PublicCourse;
    const place = `대신 ${BUILDING_NAMES[c.building]} ${c.room}`;
    const site = new URL(req.url).origin;
    const desc = [c.topic ? `교육 주제: ${c.topic}` : null, c.meal ? `식사: ${c.meal}` : null, `대신동: ${site}`]
      .filter(Boolean)
      .join("\n");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//daishindong//ko",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${c.id}@daishindong`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(new Date(c.starts_at))}`,
      `DTEND:${stamp(new Date(c.ends_at))}`,
      `SUMMARY:${esc(c.title)}`,
      `LOCATION:${esc(place)}`,
      `DESCRIPTION:${esc(desc)}`,
      `URL:${site}/place/home`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(c.title)}`,
      "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    const body = lines.map(fold).join("\r\n") + "\r\n";
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="course.ics"; filename*=UTF-8''${encodeURIComponent(c.title)}.ics`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[api/ics]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
