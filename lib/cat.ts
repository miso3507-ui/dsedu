import { BUILDING_NAMES, FLOORS } from "@/lib/buildings";
import { COLS, GRID, PLAYGROUND, ROWS, TILE, isWalkable } from "@/lib/village-map";

// 숨은 고양이 찾기: 서버·화면이 함께 쓰는 모양과 규칙

export const CAT_CHANNEL = "dsd-cat";
export const CAT_EVENT = "game";
export const HINT_MAX = 30;
/** 찾은 사람을 보여 주는 시간 (관리자가 [안내 내리기]로 더 일찍 내릴 수 있다) */
export const WINNER_SHOW_MS = 3 * 60_000;
/** 이보다 오래된 놀이는 끝난 것으로 본다 (담당자가 끝내기를 잊었을 때) */
export const GAME_MAX_MS = 3 * 3_600_000;

/** 마을이면 x·y는 픽셀(칸 가운데), 방이면 x는 왼쪽 %, y는 바닥에서 % */
export type CatGame = {
  round: string;
  status: "playing" | "found" | "stopped";
  place: string;
  x: number;
  y: number;
  hint: string | null;
  started_at: string;
  winner: string | null;
  found_at: string | null;
};

/** 숨길 수 있는 곳: 마을, 본사·연수원의 모든 층 */
export const CAT_PLACES: { id: string; label: string }[] = [
  { id: "village", label: "마을" },
  ...(["hq", "training"] as const).flatMap((b) =>
    FLOORS[b].map((f) => ({ id: `${b}-${f.floor}`, label: `${BUILDING_NAMES[b]} ${f.floor}층 ${f.name}` })),
  ),
];

export function isCatPlace(v: unknown): v is string {
  return typeof v === "string" && CAT_PLACES.some((p) => p.id === v);
}

export function catPlaceLabel(id: string): string {
  return CAT_PLACES.find((p) => p.id === id)?.label ?? id;
}

/** 그곳 안에서 고양이 자리를 무작위로 고른다 */
export function randomCatSpot(place: string, rand: () => number = Math.random): { x: number; y: number } {
  if (place === "village") {
    const tiles: { x: number; y: number }[] = [];
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        const inPlayground =
          x >= PLAYGROUND.x && x < PLAYGROUND.x + PLAYGROUND.w && y >= PLAYGROUND.y && y < PLAYGROUND.y + PLAYGROUND.h;
        // 길 위는 너무 쉬우니 풀밭·꽃밭에만 숨긴다
        if (isWalkable({ x, y }) && GRID[y][x] !== "path" && !inPlayground) tiles.push({ x, y });
      }
    }
    const t = tiles[Math.floor(rand() * tiles.length)];
    return { x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 };
  }
  return { x: Math.round(14 + rand() * 72), y: Math.round(6 + rand() * 26) };
}

/** 화면에 띄울지: 끝냈거나 너무 오래된 놀이, 찾은 지 3분 지난 놀이는 숨긴다 */
export function visibleGame(g: CatGame | null, now = Date.now()): CatGame | null {
  if (!g || g.status === "stopped") return null;
  if (g.status === "playing") return now - Date.parse(g.started_at) < GAME_MAX_MS ? g : null;
  return g.found_at && now - Date.parse(g.found_at) < WINNER_SHOW_MS ? g : null;
}

/** 별명: 공백 정리, 1~10자 */
export function cleanNickname(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t && [...t].length <= 10 ? t : null;
}

export function cleanHint(v: unknown): string | null | false {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return false;
  const t = v.replace(/\s+/g, " ").trim();
  if (!t) return null;
  return [...t].length <= HINT_MAX ? t : false;
}

/** 고양이 그림 (직접 그린 SVG). 마을(Phaser)과 방 안에서 같이 쓴다 */
export const CAT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 56">
<path d="M50 40c8-2 11-10 7-16" fill="none" stroke="#e59a4b" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="32" cy="41" rx="19" ry="13" fill="#f4b266"/>
<ellipse cx="32" cy="45" rx="10" ry="7" fill="#fff4e2"/>
<path d="M13 22 L15 4 L27 14 Z" fill="#f4b266"/><path d="M51 22 L49 4 L37 14 Z" fill="#f4b266"/>
<path d="M16 18 L17 9 L23 14 Z" fill="#f7c7c7"/><path d="M48 18 L47 9 L41 14 Z" fill="#f7c7c7"/>
<circle cx="32" cy="24" r="17" fill="#f4b266"/>
<path d="M26 11 l2 6 M32 9 v7 M38 11 l-2 6" stroke="#e59a4b" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="25" cy="25" r="2.6" fill="#4a3f35"/><circle cx="39" cy="25" r="2.6" fill="#4a3f35"/>
<path d="M30 30 h4 l-2 2.4 z" fill="#d9775b"/>
<path d="M32 32.4 q-2 3 -5 1.4 M32 32.4 q2 3 5 1.4" fill="none" stroke="#4a3f35" stroke-width="1.6" stroke-linecap="round"/>
<path d="M20 30 h-8 M20 33 l-7 2 M44 30 h8 M44 33 l7 2" stroke="#4a3f35" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;

// Phaser는 data 주소를 base64로만 읽는다 (그림은 영문자뿐이라 btoa로 충분)
export const CAT_DATA_URI = `data:image/svg+xml;base64,${btoa(CAT_SVG)}`;
