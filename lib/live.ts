// 강의 도우미: 쉬는 시간 타이머 · OX 퀴즈 · 질문함 (서버·브라우저 같이 쓰는 규칙)
import { PLAYGROUND, TILE, type Point } from "@/lib/village-map";

export const LIVE_CHANNEL = "dsd-live";
export const LIVE_EVENT = "state";

export const TIMER_LABEL_MAX = 20;
export const TIMER_MAX_MIN = 60;
/** 타이머가 끝난 뒤 "돌아와 주세요"를 보여 주는 시간 */
export const TIMER_AFTER_MS = 5 * 60_000;
export const OX_MAX = 60;
/** 이보다 오래된 OX 문제는 감춘다 */
export const OX_MAX_MS = 2 * 60 * 60_000;
/** 정답을 공개한 OX 문제는 이만큼 뒤에 저절로 내려간다 (게임 중에는 다음 문제까지 남는다) */
export const OX_REVEAL_SHOW_MS = 3 * 60_000;
/** 정답 자동 공개까지 고를 수 있는 초 (0은 끄기) */
export const OX_AUTO_CHOICES = [0, 20, 30, 60] as const;
/** 자동 공개까지 남은 초 (없으면 null) */
export function revealLeft(revealAt: string | null | undefined, now: number): number | null {
  if (!revealAt || now <= 0) return null;
  return Math.max(0, Math.ceil((new Date(revealAt).getTime() - now) / 1000));
}
export const QUESTION_MAX = 100;
/** 맞힌 사람 별명을 이만큼까지 보여 준다 */
export const WINNERS_MAX = 40;
export const ANSWER_MAX = 200;
/** 직원에게 보여 주는 답변 수 (최근 것부터) */
export const QA_SHOW = 20;
/** 한 기기가 질문을 다시 보낼 수 있는 간격 */
export const QUESTION_GAP_MS = 15_000;

/** 화면에 보내는 지금 상태 */
export type LiveView = {
  timer: { endsAt: string; label: string } | null;
  ox: {
    round: string;
    question: string;
    status: "open" | "revealed";
    answer: boolean | null;
    o: number;
    x: number;
    /** 정답 자동 공개 시각 (고르는 중일 때만) */
    revealAt?: string | null;
    /** 정답 공개 뒤: 맞힌 사람 별명 (먼저 고른 순, 최대 WINNERS_MAX명) */
    winners?: string[];
  } | null;
  /** 질문 받는 중인지 */
  qOpen: boolean;
  /** 전광판에 띄운 질문 */
  board: {
    id: number;
    text: string;
    nickname: string | null;
    answer: string | null;
  }[];
  /** OX 게임: 여러 문제 점수 (게임 중이거나 결과 발표 뒤) */
  game: OxGame | null;
  /** 답이 달려 모두에게 공개된 질문들 (최근 것부터) */
  qa: {
    id: number;
    text: string;
    nickname: string | null;
    answer: string;
    answered_at: string;
  }[];
};

export type OxGame = {
  status: "playing" | "done";
  /** 낼 문제 수 */
  total: number;
  /** 정답을 공개한 문제 수 */
  revealed: number;
  /** 지금 몇 번째 문제인지 (문제가 떠 있으면 revealed+1) */
  current: number;
  /** 점수 순 (같은 점수는 같은 등수) */
  ranking: { nickname: string; score: number; rank: number }[];
};

export const GAME_MAX = 30;
/** 전광판에 한 번에 띄우는 질문 수 */
export const BOARD_MAX = 4;
/** 순위에 보여 주는 사람 수 상한 */
export const RANKING_MAX = 60;

export const EMPTY_LIVE: LiveView = {
  timer: null,
  ox: null,
  qOpen: false,
  board: [],
  qa: [],
  game: null,
};

/** 게임 결과: 다 맞힌 사람(있으면) 아니면 1등들 */
export function gameWinners(g: OxGame) {
  const perfect = g.revealed > 0 ? g.ranking.filter((r) => r.score === g.revealed) : [];
  if (perfect.length)
    return {
      perfect: true,
      names: perfect.map((r) => r.nickname),
      score: g.revealed,
    };
  const top = g.ranking.filter((r) => r.rank === 1 && r.score > 0);
  return {
    perfect: false,
    names: top.map((r) => r.nickname),
    score: top[0]?.score ?? 0,
  };
}

/** 관리자 화면에서 보는 질문 */
/** 보관함에서 한 번에 보여 주는 질문 수 */
export const ARCHIVE_MAX = 500;

export type LiveQuestion = {
  id: number;
  text: string;
  nickname: string | null;
  hidden: boolean;
  created_at: string;
  answer: string | null;
};

/** 글자를 다듬는다. 비었으면 null, 너무 길면 false */
export function cleanText(v: unknown, max: number): string | null | false {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return false;
  const t = v.replace(/\s+/g, " ").trim();
  if (!t) return null;
  return [...t].length > max ? false : t;
}

/** 기기 번호: 기기가 만든 무작위 글자 (8~64자) */
export function isVoter(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);
}

/** 타이머가 아직 보여야 하나 */
export function timerVisible(t: LiveView["timer"], now = Date.now()) {
  return !!t && new Date(t.endsAt).getTime() + TIMER_AFTER_MS > now;
}

/** 남은 시간 "m:ss" (끝났으면 null) */
export function timeLeft(endsAt: string, now = Date.now()): string | null {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return null;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// OX 자리: 공터 오른쪽 반이 O, 왼쪽 반이 X. 가운데 줄 칸은 어느 쪽도 아니다.
const MID = Math.floor(PLAYGROUND.x + PLAYGROUND.w / 2);

/** 이 칸에 서 있으면 고른 답 (공터 밖·가운데 줄이면 null) */
export function oxPickAt(p: Point): boolean | null {
  const P = PLAYGROUND;
  if (p.y < P.y || p.y >= P.y + P.h || p.x < P.x || p.x >= P.x + P.w || p.x === MID) return null;
  return p.x > MID;
}

/** 걸어가 설 자리: 그쪽 반의 안쪽 칸들 */
export function oxZone(pick: boolean): Point[] {
  const P = PLAYGROUND;
  const xs = pick ? [MID + 1, P.x + P.w - 2] : [P.x + 1, MID - 1];
  const out: Point[] = [];
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = P.y + 2; y <= P.y + P.h - 2; y++) out.push({ x, y });
  return out;
}

/** 그쪽 반 바닥 (픽셀 네모) */
export function oxArea(pick: boolean) {
  const P = PLAYGROUND;
  const x0 = (pick ? MID + 1 : P.x) * TILE;
  const x1 = (pick ? P.x + P.w : MID) * TILE;
  return { x: x0, y: P.y * TILE, w: x1 - x0, h: P.h * TILE };
}

/** O·X 팻말 자리 (픽셀): 각 반의 가운데 위쪽 */
export function oxSign(pick: boolean) {
  const a = oxArea(pick);
  return { x: a.x + a.w / 2, y: a.y + 1.1 * TILE };
}
