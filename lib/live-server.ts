import "server-only";
import {
  EMPTY_LIVE,
  LIVE_CHANNEL,
  LIVE_EVENT,
  BOARD_MAX,
  OX_MAX_MS,
  OX_REVEAL_SHOW_MS,
  QA_SHOW,
  RANKING_MAX,
  WINNERS_MAX,
  type LiveView,
  type OxGame,
} from "@/lib/live";
import { getServerSupabase } from "@/lib/supabase/server";

export const STATE_COLUMNS =
  "timer_ends_at, timer_label, ox_round, ox_question, ox_status, ox_answer, ox_started_at, q_open, q_shown";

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
  ox_game?: string | null;
  ox_game_status?: "playing" | "done" | null;
  ox_game_started_at?: string | null;
  ox_game_total?: number | null;
};

export const GAME_COLUMNS = "ox_game, ox_game_status, ox_game_total";
export type GameRow = {
  ox_game: string | null;
  ox_game_status: "playing" | "done" | null;
  ox_game_total: number | null;
};

/** 게임 칸 (0009 전이면 null) */
export async function readGameRow(): Promise<GameRow | null> {
  const { data, error } = await getServerSupabase().from("live_state").select(GAME_COLUMNS).eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return data as GameRow;
}

/** 정답 자동 공개 시각 (0010 전이면 null) */
async function readRevealAt(): Promise<string | null> {
  const { data, error } = await getServerSupabase().from("live_state").select("ox_reveal_at").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return (data as { ox_reveal_at: string | null }).ox_reveal_at;
}

/**
 * 정답 공개. 고르는 중인 그 문제일 때만 바꿔서 두 번 공개되지 않는다 (자동 공개와 버튼이 겹쳐도 한 번).
 * 게임 중이면 이 문제를 게임에 넣고, 정한 수를 다 냈으면 결과 발표. 공개했으면 true
 */
export async function revealOx(round: string, answer: boolean): Promise<boolean> {
  const sb = getServerSupabase();
  const now = new Date().toISOString();
  // ox_started_at을 공개 시각으로 바꿔서 3분 뒤 저절로 내려가게 한다
  const { data: done, error } = await sb
    .from("live_state")
    .update({ ox_status: "revealed", ox_answer: answer, ox_started_at: now, updated_at: now })
    .eq("id", 1)
    .eq("ox_round", round)
    .eq("ox_status", "open")
    .select("ox_question");
  if (error) throw error;
  if (!done?.length) return false;
  await sb.from("live_state").update({ ox_reveal_at: null }).eq("id", 1); // 0010 전이면 그냥 실패
  const g = await readGameRow();
  if (g?.ox_game && g.ox_game_status === "playing") {
    const { error: e2 } = await sb.from("ox_rounds").upsert({
      round,
      game: g.ox_game,
      question: (done[0] as { ox_question: string | null }).ox_question ?? "",
      answer,
      revealed_at: now,
    });
    if (e2) throw e2;
    const { count } = await sb.from("ox_rounds").select("round", { count: "exact", head: true }).eq("game", g.ox_game);
    if (g.ox_game_total && (count ?? 0) >= g.ox_game_total) await writeLive({ ox_game_status: "done" });
  }
  return true;
}

/** 게임 점수: 정답 공개한 문제마다 마지막으로 고른 답이 맞으면 1점 */
export async function readGame(g: GameRow, openRound: string | null): Promise<OxGame | null> {
  if (!g.ox_game || !g.ox_game_status) return null;
  const sb = getServerSupabase();
  const { data: rounds, error } = await sb.from("ox_rounds").select("round, answer").eq("game", g.ox_game);
  if (error) return null;
  const answers = new Map((rounds ?? []).map((r) => [r.round as string, r.answer as boolean]));
  const players = new Map<string, { nickname: string; score: number; at: string }>();
  if (answers.size) {
    const { data: votes } = await sb
      .from("ox_votes")
      .select("round, voter, nickname, pick, created_at")
      .in("round", [...answers.keys()])
      .limit(5000);
    for (const v of votes ?? []) {
      const p = players.get(v.voter) ?? {
        nickname: v.nickname ?? "직원",
        score: 0,
        at: "",
      };
      if (v.nickname && v.created_at > p.at) {
        p.nickname = v.nickname;
        p.at = v.created_at;
      }
      if (answers.get(v.round) === v.pick) p.score += 1;
      players.set(v.voter, p);
    }
  }
  const sorted = [...players.values()].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname, "ko"));
  const ranking = sorted.slice(0, RANKING_MAX).map((p) => ({
    nickname: p.nickname,
    score: p.score,
    rank: 1 + sorted.filter((q) => q.score > p.score).length,
  }));
  const revealed = answers.size;
  const total = g.ox_game_total ?? revealed;
  const waiting = openRound && !answers.has(openRound) ? 1 : 0;
  return {
    status: g.ox_game_status,
    total,
    revealed,
    current: Math.min(total, revealed + waiting),
    ranking,
  };
}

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
  const gameRow = await readGameRow();
  const view: LiveView = { ...EMPTY_LIVE, qOpen: row.q_open, qa: answered };
  if (row.timer_ends_at)
    view.timer = {
      endsAt: row.timer_ends_at,
      label: row.timer_label ?? "쉬는 시간",
    };
  // 문제는 2시간까지, 정답 공개 뒤에는 3분까지 (게임 중이면 다음 문제를 낼 때까지)
  const oxAge = row.ox_started_at ? Date.now() - new Date(row.ox_started_at).getTime() : Infinity;
  const gamePlaying = gameRow?.ox_game_status === "playing";
  const fresh = oxAge < OX_MAX_MS && (row.ox_status !== "revealed" || gamePlaying || oxAge < OX_REVEAL_SHOW_MS);
  if (row.ox_round && row.ox_question && row.ox_status && fresh) {
    // 자동 공개 시각이 지났으면 지금 공개하고 다시 읽는다 (누가 먼저 읽든 한 번만 공개된다)
    const revealAt = row.ox_status === "open" ? await readRevealAt() : null;
    if (revealAt && row.ox_answer !== null && Date.now() >= new Date(revealAt).getTime()) {
      if (await revealOx(row.ox_round, row.ox_answer)) {
        const next = await readLive();
        await broadcastLive(next);
        return next;
      }
    }
    const [o, x] = await Promise.all([countPick(row.ox_round, true), countPick(row.ox_round, false)]);
    view.ox = {
      round: row.ox_round,
      question: row.ox_question,
      status: row.ox_status,
      // 정답은 공개한 뒤에만 내려보낸다 (자동 공개용으로 미리 넣어 둔 정답이 새지 않게)
      answer: row.ox_status === "revealed" ? row.ox_answer : null,
      revealAt: row.ox_status === "open" ? revealAt : null,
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
  if (gameRow) view.game = await readGame(gameRow, view.ox?.status === "open" ? view.ox.round : null);
  view.board = await readBoard(row.q_shown);
  return view;
}

/** 전광판에 띄운 질문들 (먼저 띄운 순). 0009 전이면 예전처럼 한 개 (q_shown) */
async function readBoard(legacy: number | null): Promise<LiveView["board"]> {
  const sb = getServerSupabase();
  const list = () =>
    sb
      .from("live_questions")
      .select("id, text, nickname, answer")
      .eq("hidden", false)
      .not("on_board_at", "is", null)
      .order("on_board_at", { ascending: true })
      .limit(BOARD_MAX);
  let multi = await list();
  if (!multi.error && legacy) {
    // 0009 전에 한 개만 띄우던 질문을 새 목록으로 옮긴다 (한 번만)
    await sb
      .from("live_questions")
      .update({ on_board_at: new Date().toISOString() })
      .eq("id", legacy)
      .is("on_board_at", null);
    await writeLive({ q_shown: null });
    multi = await list();
  }
  if (!multi.error) return (multi.data ?? []) as LiveView["board"];
  if (!legacy) return [];
  const one = await sb.from("live_questions").select("id, text, nickname, hidden").eq("id", legacy).maybeSingle();
  if (!one.data || one.data.hidden) return [];
  return [
    {
      id: one.data.id,
      text: one.data.text,
      nickname: one.data.nickname,
      answer: null,
    },
  ];
}

/** 질문을 전광판에 띄운다. 넘치면 가장 먼저 띄운 것부터 내린다. 0009 전이면 한 개만 */
export async function boardShow(id: number) {
  const db = () => getServerSupabase().from("live_questions");
  const { error } = await db().update({ on_board_at: new Date().toISOString() }).eq("id", id);
  if (error) {
    await writeLive({ q_shown: id });
    return;
  }
  const { data } = await db()
    .select("id")
    .not("on_board_at", "is", null)
    .eq("hidden", false)
    .order("on_board_at", { ascending: false });
  const extra = (data ?? []).slice(BOARD_MAX).map((r) => r.id as number);
  if (extra.length) await db().update({ on_board_at: null }).in("id", extra);
}

/** 전광판에서 내린다 (id 없으면 모두) */
export async function boardHide(id?: number) {
  const q = getServerSupabase().from("live_questions").update({ on_board_at: null });
  await (id ? q.eq("id", id) : q.not("on_board_at", "is", null));
  // 예전 한 칸(q_shown)은 모두 내릴 때나 바로 그 질문일 때만 비운다
  const { data } = await getServerSupabase().from("live_state").select("q_shown").eq("id", 1).maybeSingle();
  if (data?.q_shown && (!id || data.q_shown === id)) await writeLive({ q_shown: null });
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
