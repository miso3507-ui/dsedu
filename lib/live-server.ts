import "server-only";
import { EMPTY_LIVE, LIVE_CHANNEL, LIVE_EVENT, OX_MAX_MS, QA_SHOW, WINNERS_MAX, type LiveView } from "@/lib/live";
import { getServerSupabase } from "@/lib/supabase/server";

export const STATE_COLUMNS = "timer_ends_at, timer_label, ox_round, ox_question, ox_status, ox_answer, ox_started_at, q_open, q_shown";

type StateRow = {
  timer_ends_at: string | null;
  timer_label: string | null;
  ox_round: string | null;
  ox_question: string | null;
  ox_status: "open" | "revealed" | null;
  ox_answer: boolean | null;
  ox_started_at: string | null;
  q_open: boolean;
  q_shown: number | null;
};

async function countPick(round: string, pick: boolean) {
  const { count, error } = await getServerSupabase()
    .from("ox_votes")
    .select("voter", { count: "exact", head: true })
    .eq("round", round)
    .eq("pick", pick);
  if (error) throw error;
  return count ?? 0;
}

/** 지금 상태를 읽어 화면용으로 만든다 */
export async function readLive(): Promise<LiveView> {
  const sb = getServerSupabase();
  const { data, error } = await sb.from("live_state").select(STATE_COLUMNS).eq("id", 1).maybeSingle();
  if (error) throw error;
  const row = data as StateRow | null;
  // 답이 달린 질문 (숨긴 것 빼고). 0008 칸이 없으면 빈 목록
  const qa = await sb
    .from("live_questions")
    .select("id, text, nickname, answer, answered_at")
    .eq("hidden", false)
    .not("answer", "is", null)
    .order("answered_at", { ascending: false })
    .limit(QA_SHOW);
  const answered = (qa.error ? [] : (qa.data ?? [])) as LiveView["qa"];
  if (!row) return { ...EMPTY_LIVE, qa: answered };
  const view: LiveView = { ...EMPTY_LIVE, qOpen: row.q_open, qa: answered };
  if (row.timer_ends_at) view.timer = { endsAt: row.timer_ends_at, label: row.timer_label ?? "쉬는 시간" };
  const fresh = row.ox_started_at && Date.now() - new Date(row.ox_started_at).getTime() < OX_MAX_MS;
  if (row.ox_round && row.ox_question && row.ox_status && fresh) {
    const [o, x] = await Promise.all([countPick(row.ox_round, true), countPick(row.ox_round, false)]);
    view.ox = {
      round: row.ox_round,
      question: row.ox_question,
      status: row.ox_status,
      answer: row.ox_status === "revealed" ? row.ox_answer : null,
      o,
      x,
    };
    // 정답 공개: 맞힌 사람 별명 (마지막으로 고른 답 기준, 먼저 고른 순)
    if (row.ox_status === "revealed" && row.ox_answer !== null) {
      const { data: w } = await sb
        .from("ox_votes")
        .select("nickname")
        .eq("round", row.ox_round)
        .eq("pick", row.ox_answer)
        .not("nickname", "is", null)
        .order("created_at", { ascending: true })
        .limit(WINNERS_MAX);
      view.ox.winners = (w ?? []).map((r) => r.nickname as string);
    }
  }
  if (row.q_shown) {
    const q = await sb.from("live_questions").select("id, text, nickname, hidden").eq("id", row.q_shown).maybeSingle();
    if (q.data && !q.data.hidden) {
      view.shown = {
        id: q.data.id,
        text: q.data.text,
        nickname: q.data.nickname,
        answer: answered.find((a) => a.id === q.data!.id)?.answer ?? null,
      };
    }
  }
  return view;
}

/** 상태를 바꾼다 (줄이 없으면 만든다) */
export async function writeLive(patch: Partial<StateRow>) {
  const { error } = await getServerSupabase()
    .from("live_state")
    .upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** 모두에게 지금 상태를 방송한다. 실패해도 화면이 30초마다 다시 읽는다 */
export async function broadcastLive(view: LiveView) {
  try {
    await getServerSupabase().channel(LIVE_CHANNEL).httpSend(LIVE_EVENT, { view });
  } catch (err) {
    console.error("[live] broadcast", err);
  }
}

/** 다시 읽어서 방송하고 돌려준다 */
export async function publishLive() {
  const view = await readLive();
  await broadcastLive(view);
  return view;
}
