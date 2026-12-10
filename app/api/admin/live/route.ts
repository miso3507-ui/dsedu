import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { ANSWER_MAX, cleanText, OX_MAX, TIMER_LABEL_MAX, TIMER_MAX_MIN, type LiveQuestion } from "@/lib/live";
import { publishLive, readLive, writeLive } from "@/lib/live-server";
import { getServerSupabase } from "@/lib/supabase/server";

const DB_HINT = "강의 도우미 표를 못 읽었어요. DB에 0007 표를 넣었는지 확인해 주세요";

async function questions(): Promise<LiveQuestion[]> {
  const db = () => getServerSupabase().from("live_questions");
  const res = await db().select("id, text, nickname, hidden, created_at, answer").order("created_at", { ascending: false }).limit(50);
  if (!res.error) return (res.data ?? []) as LiveQuestion[];
  // 답변 칸(0008)이 아직 없으면 답 없이
  const old = await db().select("id, text, nickname, hidden, created_at").order("created_at", { ascending: false }).limit(50);
  if (old.error) throw old.error;
  return (old.data ?? []).map((q) => ({ ...q, answer: null })) as LiveQuestion[];
}

// 관리자 전용: 지금 상태 + 최근 질문 50개
export async function GET() {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  try {
    const [view, list] = await Promise.all([readLive(), questions()]);
    return NextResponse.json({ view, questions: list });
  } catch (err) {
    console.error("[api/admin/live GET]", err);
    return NextResponse.json({ error: DB_HINT }, { status: 500 });
  }
}

type Body = {
  action?: unknown;
  minutes?: unknown;
  label?: unknown;
  question?: unknown;
  answer?: unknown;
  id?: unknown;
  text?: unknown;
};

// 관리자 전용: 타이머·OX·질문함 켜고 끄기
export async function POST(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
  try {
    switch (b.action) {
      case "timer_start": {
        const min = Number(b.minutes);
        if (!Number.isInteger(min) || min < 1 || min > TIMER_MAX_MIN) return bad(`1~${TIMER_MAX_MIN}분으로 적어 주세요`);
        const label = cleanText(b.label, TIMER_LABEL_MAX);
        if (label === false) return bad(`이름은 ${TIMER_LABEL_MAX}자까지 써 주세요`);
        await writeLive({ timer_ends_at: new Date(Date.now() + min * 60_000).toISOString(), timer_label: label ?? "쉬는 시간" });
        break;
      }
      case "timer_stop":
        await writeLive({ timer_ends_at: null, timer_label: null });
        break;
      case "ox_start": {
        const q = cleanText(b.question, OX_MAX);
        if (!q) return bad(`문제를 ${OX_MAX}자 안으로 적어 주세요`);
        await writeLive({
          ox_round: crypto.randomUUID(),
          ox_question: q,
          ox_status: "open",
          ox_answer: null,
          ox_started_at: new Date().toISOString(),
        });
        break;
      }
      case "ox_reveal": {
        if (typeof b.answer !== "boolean") return bad("정답을 골라 주세요");
        const view = await readLive();
        if (!view.ox) return bad("지금 낸 문제가 없어요");
        await writeLive({ ox_status: "revealed", ox_answer: b.answer });
        break;
      }
      case "ox_stop":
        await writeLive({ ox_round: null, ox_question: null, ox_status: null, ox_answer: null, ox_started_at: null });
        break;
      case "q_open":
      case "q_close":
        await writeLive({ q_open: b.action === "q_open" });
        break;
      case "q_show":
      case "q_hide": {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id < 1) return bad("질문을 골라 주세요");
        if (b.action === "q_hide") {
          const { error } = await getServerSupabase().from("live_questions").update({ hidden: true }).eq("id", id);
          if (error) throw error;
          const now = await readLive();
          if (now.shown?.id === id) await writeLive({ q_shown: null });
        } else {
          await writeLive({ q_shown: id });
        }
        break;
      }
      case "q_answer": {
        // 답을 달면 모두에게 공개, 비우면 공개를 거둔다
        const id = Number(b.id);
        if (!Number.isInteger(id) || id < 1) return bad("질문을 골라 주세요");
        const text = cleanText(b.text, ANSWER_MAX);
        if (text === false) return bad(`답변은 ${ANSWER_MAX}자까지 써 주세요`);
        const { error } = await getServerSupabase()
          .from("live_questions")
          .update({ answer: text, answered_at: text ? new Date().toISOString() : null })
          .eq("id", id);
        if (error) {
          console.error("[api/admin/live q_answer]", error);
          return NextResponse.json({ error: "답변 칸이 없어요. DB에 0008을 넣었는지 확인해 주세요" }, { status: 500 });
        }
        break;
      }
      case "q_unshow":
        await writeLive({ q_shown: null });
        break;
      default:
        return bad("bad");
    }
    const [view, list] = await Promise.all([publishLive(), questions()]);
    return NextResponse.json({ view, questions: list });
  } catch (err) {
    console.error("[api/admin/live POST]", err);
    return NextResponse.json({ error: DB_HINT }, { status: 500 });
  }
}
