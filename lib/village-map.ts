import type { BuildingId } from "./buildings";

// 마을 지도: 칸(타일) 단위 격자. 그림은 Phaser에서 코드로 직접 그린다.
export const TILE = 32;
export const COLS = 16;
export const ROWS = 26;

export type Tile = "grass" | "path" | "flower" | "tree" | "water" | "building" | "bench" | "hoop" | "goal" | "sign" | "mailbox" | "board" | "pot";
export type Point = { x: number; y: number };

export type BuildingSpot = {
  id: BuildingId;
  x: number;
  y: number;
  w: number;
  h: number;
  door: Point; // 건물 바로 아래, 걸어서 닿는 문 앞 칸
  roof: number; // 지붕 색
  wall: number; // 벽 색
};

export const BUILDING_SPOTS: BuildingSpot[] = [
  { id: "hq", x: 4, y: 2, w: 8, h: 5, door: { x: 8, y: 7 }, roof: 0x5b8fd6, wall: 0xfdf3df },
  { id: "training", x: 1, y: 11, w: 5, h: 4, door: { x: 3, y: 15 }, roof: 0xd9775b, wall: 0xfff4e0 },
  { id: "home", x: 10, y: 18, w: 5, h: 4, door: { x: 12, y: 22 }, roof: 0x7cbf63, wall: 0xfff9ec },
];

/** 연못 (가로 3칸 × 세로 4칸). 헤엄치면 이 가운데를 빙글빙글 돈다 */
export const POND = { x: 10, y: 11, w: 3, h: 4 };
export const POND_SWIM = { cx: (POND.x + POND.w / 2) * TILE, cy: (POND.y + POND.h / 2) * TILE, rx: 24, ry: 36 };

/** 벤치: 벤치 칸(못 지나감)과 그 앞 앉으러 가는 칸 */
export type Bench = { at: Point; seat: Point };
export const BENCHES: Bench[] = [
  { at: { x: 5, y: 10 }, seat: { x: 5, y: 9 } }, // 본사 앞 길가
  { at: { x: 13, y: 12 }, seat: { x: 13, y: 11 } }, // 연못 옆
  { at: { x: 10, y: 16 }, seat: { x: 9, y: 16 } }, // My홈 가는 길
];

/**
 * 연수원 앞 공터 (칸 단위). 왼쪽 위에 농구 골대, 오른쪽에 축구 골대가 있다.
 * 골대 칸은 지나갈 수 없다. 공은 칸이 아니라 픽셀로 움직인다.
 */
export const PLAYGROUND = { x: 1, y: 17, w: 7, h: 7 };
/** 건물 문 옆 "오시는 길" 표지판 (지나갈 수 없다) */
export const SIGNS: { id: "hq" | "training"; at: Point }[] = [
  { id: "training", at: { x: 4, y: 15 } },
  { id: "hq", at: { x: 9, y: 7 } },
];
export const HOOP: Point = { x: 1, y: 18 };
/** 우체통: My홈 가는 길 벤치 오른쪽 (지나갈 수 없다) */
export const MAILBOX: Point = { x: 11, y: 16 };
/** 자유 게시판: 본사 앞 왼쪽 길가 잔디, 가로 2칸 (지나갈 수 없다) */
export const NOTICE_BOARD: Point = { x: 5, y: 8 };
/** 모두의 화분: 연수원 "오시는 길" 팻말 오른쪽, 큰길 바로 왼쪽 잔디 (지나갈 수 없다) */
export const GARDEN_POT: Point = { x: 7, y: 15 };
/** 마을 입구: 아래쪽 길(8~12칸) 가운데에서 맨 아래 나무 줄을 비우고 아치 플래카드를 세운다. 축구장(1~7칸)과 겹치지 않는다 */
export const ENTRANCE: Point = { x: 10, y: ROWS - 1 };
export const SOCCER_GOAL: Point[] = [
  { x: 7, y: 21 },
  { x: 7, y: 22 },
];

const TREES: Point[] = [
  { x: 1, y: 3 }, { x: 2, y: 6 }, { x: 13, y: 3 }, { x: 14, y: 7 }, { x: 1, y: 9 },
  { x: 13, y: 15 }, { x: 14, y: 11 }, { x: 2, y: 19 }, { x: 4, y: 22 }, { x: 1, y: 23 },
  { x: 6, y: 9 }, { x: 11, y: 9 }, { x: 14, y: 23 }, { x: 5, y: 18 },
];

const FLOWERS: Point[] = [
  { x: 3, y: 8 }, { x: 12, y: 8 }, { x: 6, y: 13 }, { x: 10, y: 15 }, { x: 3, y: 21 },
  { x: 6, y: 20 }, { x: 13, y: 17 }, { x: 10, y: 23 }, { x: 2, y: 13 }, { x: 14, y: 20 },
];

function buildGrid(): Tile[][] {
  const grid: Tile[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => "grass" as Tile));
  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) grid[y][x] = t;
  };
  const hLine = (y: number, x1: number, x2: number) => {
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) set(x, y, "path");
  };
  const vLine = (x: number, y1: number, y2: number) => {
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) set(x, y, "path");
  };

  // 가장자리는 나무 울타리
  for (let x = 0; x < COLS; x++) {
    set(x, 0, "tree");
    set(x, ROWS - 1, "tree");
  }
  for (let y = 0; y < ROWS; y++) {
    set(0, y, "tree");
    set(COLS - 1, y, "tree");
  }

  // 연못
  for (let y = POND.y; y < POND.y + POND.h; y++) for (let x = POND.x; x < POND.x + POND.w; x++) set(x, y, "water");

  // 길: 본사 문 → 아래로 내려가는 큰길, 연수원과 My홈으로 갈라지는 길
  vLine(8, 7, 23);
  hLine(16, 3, 8);
  vLine(3, 15, 16);
  hLine(23, 8, 12);
  vLine(12, 22, 23);
  hLine(9, 4, 12);

  const inPlayground = (p: Point) =>
    p.x >= PLAYGROUND.x && p.x < PLAYGROUND.x + PLAYGROUND.w && p.y >= PLAYGROUND.y && p.y < PLAYGROUND.y + PLAYGROUND.h;
  for (const p of TREES) if (grid[p.y][p.x] === "grass" && !inPlayground(p)) set(p.x, p.y, "tree");
  for (const p of FLOWERS) if (grid[p.y][p.x] === "grass" && !inPlayground(p)) set(p.x, p.y, "flower");
  set(HOOP.x, HOOP.y, "hoop");
  for (const p of SOCCER_GOAL) set(p.x, p.y, "goal");

  for (const b of BENCHES) set(b.at.x, b.at.y, "bench");

  for (const b of BUILDING_SPOTS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) set(x, y, "building");
    set(b.door.x, b.door.y, "path");
  }
  for (const s of SIGNS) set(s.at.x, s.at.y, "sign");
  // 마을 입구: 맨 아래 나무 줄을 비우고 길을 잇는다
  for (let x = ENTRANCE.x - 2; x <= ENTRANCE.x + 2; x++) set(x, ENTRANCE.y, "grass");
  vLine(ENTRANCE.x, 23, ENTRANCE.y);
  set(MAILBOX.x, MAILBOX.y, "mailbox");
  set(NOTICE_BOARD.x, NOTICE_BOARD.y, "board");
  set(NOTICE_BOARD.x + 1, NOTICE_BOARD.y, "board");
  set(GARDEN_POT.x, GARDEN_POT.y, "pot");
  return grid;
}

export const GRID: Tile[][] = buildGrid();

export function isWalkable(p: Point): boolean {
  if (p.x < 0 || p.x >= COLS || p.y < 0 || p.y >= ROWS) return false;
  const t = GRID[p.y][p.x];
  return t === "grass" || t === "path" || t === "flower";
}

export function buildingAt(p: Point): BuildingSpot | null {
  return BUILDING_SPOTS.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) ?? null;
}

export function benchAt(p: Point): Bench | null {
  return BENCHES.find((b) => b.at.x === p.x && b.at.y === p.y) ?? null;
}

export function spotOf(id: BuildingId): BuildingSpot {
  const spot = BUILDING_SPOTS.find((b) => b.id === id);
  if (!spot) throw new Error(`unknown building ${id}`);
  return spot;
}

const DIRS: Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** 가장 짧은 길(상하좌우 이동). 시작 칸 제외, 도착 칸 포함. 못 가면 null */
export function findPath(from: Point, to: Point): Point[] | null {
  if (!isWalkable(to)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const key = (p: Point) => p.y * COLS + p.x;
  const prev = new Map<number, number>();
  const queue: Point[] = [from];
  prev.set(key(from), -1);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.x === to.x && cur.y === to.y) break;
    for (const d of DIRS) {
      const next = { x: cur.x + d.x, y: cur.y + d.y };
      if (!isWalkable(next) || prev.has(key(next))) continue;
      prev.set(key(next), key(cur));
      queue.push(next);
    }
  }
  if (!prev.has(key(to))) return null;
  const path: Point[] = [];
  for (let k = key(to); k !== key(from); k = prev.get(k)!) {
    path.push({ x: k % COLS, y: Math.floor(k / COLS) });
  }
  return path.reverse();
}

/** 나무나 연못을 눌렀을 때, 가장 가까운 걸을 수 있는 칸 */
export function nearestWalkable(p: Point): Point | null {
  for (let r = 1; r <= 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const q = { x: p.x + dx, y: p.y + dy };
        if (isWalkable(q)) return q;
      }
    }
  }
  return null;
}
