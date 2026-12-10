import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { ANSWER_MAX, cleanText, GAME_MAX, OX_MAX, TIMER_LABEL_MAX, TIMER_MAX_MIN, type LiveQuestion } from "@/lib/live";
import { boardHide, boardShow, publishLive, readGameRow, readLive, STATE_COLUMNS, writeLive } from "@/lib/live-server";
import { getServerSupabase } from "@/lib/supabase/server";

const DB_HINT = "강의 도우미 표를 못 읽었어요. DB에 0007 표를 넣었는지 확인해 주세요";

async function questions(): Promise<LiveQuestion[]> {
  const db = () => getServerSupabase().from("live_questions");
  const res = await db()
    .select("id, text, nickname, hidden, created_at, answer")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!res.error) return (res.data ?? []) as LiveQuestion[];
  // 답변 칸(0008)이 아직 없으면 답 없이
  const old = await db()
    .select("id, text, nickname, hidden, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (old.error) throw old.error;
  return (old.data ?? []).map((q) => ({
    ...q,
    answer: null,
  })) as LiveQuestion[];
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
  total?: unknown;
};

const GAME_HINT = "게임 표가 없어요. DB에 0009를 넣었는지 확인해 주세요";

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
        if (!Number.isInteger(min) || min < 1 || min > TIMER_MAX_MIN)
          return bad(`1~${TIMER_MAX_MIN}분으로 적어 주세요`);
        const label = cleanText(b.label, TIMER_LABEL_MAX);
        if (label === false) return bad(`이름은 ${TIMER_LABEL_MAX}자까지 써 주세요`);
        await writeLive({
          timer_ends_at: new Date(Date.now() + min * 60_000).toISOString(),
          timer_label: label ?? "쉬는 시간",
        });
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
        // ox_started_at을 공개 시각으로 바꿔서 3분 뒤 저절로 내려가게 한다
        await writeLive({ ox_status: "revealed", ox_answer: b.answer, ox_started_at: new Date().toISOString() });
        // 게임 중이면 이 문제를 게임에 넣고, 정한 수를 다 냈으면 결과 발표
        const g = await readGameRow();
        if (g?.ox_game && g.ox_game_status === "playing") {
          const sb = getServerSupabase();
          const { data: st } = await sb.from("live_state").select(STATE_COLUMNS).eq("id", 1).maybeSingle();
          const { error } = await sb.from("ox_rounds").upsert({
            round: view.ox.round,
            game: g.ox_game,
            question: st?.ox_question ?? view.ox.question,
            answer: b.answer,
            revealed_at: new Date().toISOString(),
          });
          if (error) throw error;
          const { count } = await sb
            .from("ox_rounds")
            .select("round", { count: "exact", head: true })
            .eq("game", g.ox_game);
          if (g.ox_game_total && (count ?? 0) >= g.ox_game_total) await writeLive({ ox_game_status: "done" });
        }
        break;
      }
      case "game_start": {
        const total = Number(b.total);
        if (!Number.isInteger(total) || total < 1 || total > GAME_MAX)
          return bad(`문제 수는 1~${GAME_MAX}개로 정해 주세요`);
        try {
          await writeLive({
            ox_game: crypto.randomUUID(),
            ox_game_status: "playing",
            ox_game_total: total,
            ox_game_started_at: new Date().toISOString(),
          });
        } catch (err) {
          console.error("[api/admin/live game_start]", err);
          return NextResponse.json({ error: GAME_HINT }, { status: 500 });
        }
        break;
      }
      case "game_end": {
        const g = await readGameRow();
        if (!g?.ox_game) return bad("진행 중인 게임이 없어요");
        await writeLive({ ox_game_status: "done" });
        break;
      }
      case "game_close":
        try {
          await writeLive({
            ox_game: null,
            ox_game_status: null,
            ox_game_total: null,
            ox_game_started_at: null,
          });
        } catch (err) {
          console.error("[api/admin/live game_close]", err);
          return NextResponse.json({ error: GAME_HINT }, { status: 500 });
        }
        break;
      case "ox_stop":
        await writeLive({
          ox_round: null,
          ox_question: null,
          ox_status: null,
          ox_answer: null,
          ox_started_at: null,
        });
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
          await boardHide(id);
        } else {
          await boardShow(id);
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
          .update({
            answer: text,
            answered_at: text ? new Date().toISOString() : null,
          })
          .eq("id", id);
        if (error) {
          console.error("[api/admin/live q_answer]", error);
          return NextResponse.json({ error: "답변 칸이 없어요. DB에 0008을 넣었는지 확인해 주세요" }, { status: 500 });
        }
        break;
      }
      case "q_clear": {
        // 강의가 끝나면: 받은 질문을 모두 숨기고(기록은 남김) 전광판·직원 질문·답변을 비운다
        const db = getServerSupabase().from("live_questions");
        const { error } = await db.update({ hidden: true, on_board_at: null }).eq("hidden", false);
        if (error) throw error;
        await writeLive({ q_shown: null });
        break;
      }
      case "q_unshow": {
        // id가 있으면 그 질문만, 없으면 모두 내린다
        const id = Number(b.id);
        await boardHide(Number.isInteger(id) && id > 0 ? id : undefined);
        break;
      }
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
