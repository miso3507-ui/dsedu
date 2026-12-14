// 대신동 자유 게시판: 주제, 글자 수, 거르는 말. 서버와 화면이 같이 쓴다.

export const BOARD_TOPICS = [
  { id: "lunch", label: "점심", color: "#FFE58A" },
  { id: "book", label: "책", color: "#BFE6F5" },
  { id: "idea", label: "건의", color: "#C9EBB5" },
  { id: "free", label: "자유", color: "#F7C1D9" },
] as const;
export type BoardTopic = (typeof BOARD_TOPICS)[number]["id"];

export const BOARD_MAX = 100;
export const REPLY_MAX = 60;
/** 쪽지 하나에 달 수 있는 답글 수 */
export const REPLY_LIMIT = 30;
/** 이 날수가 지난 쪽지는 안 보이고, 매일 아침 지운다 (점심 메뉴처럼 그날 이야기 위주) */
export const BOARD_DAYS = 1;
/** 화면에 쓰는 보관 기간 */
export const BOARD_KEEP_TEXT = BOARD_DAYS === 1 ? "하루" : `${BOARD_DAYS}일`;

export type BoardReply = { id: string; body: string; createdAt: string };
export type BoardPost = {
  id: string;
  topic: BoardTopic;
  body: string;
  hearts: number;
  createdAt: string;
  replies: BoardReply[];
};

export function isBoardTopic(v: unknown): v is BoardTopic {
  return typeof v === "string" && BOARD_TOPICS.some((t) => t.id === v);
}

export function topicOf(id: BoardTopic) {
  return BOARD_TOPICS.find((t) => t.id === id) ?? BOARD_TOPICS[3];
}

/** 공백을 정리한다. 비었거나 너무 길면 null */
export function cleanBoardBody(v: unknown, max = BOARD_MAX): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s && s.length <= max ? s : null;
}

/** 쓰면 안 되는 글이면 그 까닭, 괜찮으면 null */
export function boardTextProblem(text: string): string | null {
  if (hasBadWord(text)) return "고운 말로 적어 주세요";
  if (hasContact(text)) return "전화번호·메일 주소는 적을 수 없어요";
  return null;
}

// 거르는 말: 띄어쓰기·기호를 빼고 비교한다
const BAD = [
  "씨발", "시발", "ㅅㅂ", "ㅆㅂ", "씨바", "시바새", "병신", "ㅂㅅ", "븅신", "개새", "개색", "좆", "존나", "졸라",
  "지랄", "ㅈㄹ", "미친놈", "미친년", "꺼져", "닥쳐", "느금", "니애미", "애미", "엠창", "fuck", "shit", "bitch",
];
export function hasBadWord(text: string): boolean {
  const flat = text.toLowerCase().replace(/[\s.,!?~*_\-+=/\\|'"`^()[\]{}<>:;@#$%&0-9]/g, "");
  return BAD.some((w) => flat.includes(w));
}

/** 전화번호·메일 주소 (연락처는 받지 않는다) */
export function hasContact(text: string): boolean {
  return /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/.test(text) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
}

/** "방금 전", "10분 전", "어제" 같은 말 */
export function agoText(iso: string, now = Date.now()): string {
  const min = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return d === 1 ? "어제" : `${d}일 전`;
}
