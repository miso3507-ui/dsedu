import { BUILDING_NAMES, FLOORS, type RoomKind } from "@/lib/buildings";

// 칠판 한마디: 칠판이 있는 방(회의실·교육장·강당)에 관리자가 쓰는 한 줄. 서버·브라우저 둘 다 쓴다.

export const NOTE_MAX = 40;

/** 칠판이 있는 방 종류 */
const BOARD_KINDS: RoomKind[] = ["meeting", "classroom", "hall"];

export type BoardRoom = { space: string; label: string };

/** 칠판이 있는 방 목록. space는 presence와 같은 "hq-3" 꼴 */
export const BOARD_ROOMS: BoardRoom[] = (["hq", "training"] as const).flatMap((b) =>
  FLOORS[b]
    .filter((f) => BOARD_KINDS.includes(f.kind))
    .map((f) => ({ space: `${b}-${f.floor}`, label: `${BUILDING_NAMES[b]} ${f.floor}층 ${f.name}` })),
);

export function hasBoard(kind: RoomKind): boolean {
  return BOARD_KINDS.includes(kind);
}

export function isBoardSpace(space: unknown): space is string {
  return typeof space === "string" && BOARD_ROOMS.some((r) => r.space === space);
}

/** 줄바꿈·겹친 빈칸을 한 칸으로, 앞뒤 빈칸을 지운다 */
export function cleanNote(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s.length <= NOTE_MAX ? s : null;
}

export type RoomNotes = Record<string, string>;
