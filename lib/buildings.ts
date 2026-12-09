export type BuildingId = "home" | "hq" | "training";

export const BUILDING_IDS: BuildingId[] = ["home", "hq", "training"];

export const BUILDING_NAMES: Record<BuildingId, string> = {
  home: "My홈",
  hq: "본사",
  training: "연수원",
};

export function isBuildingId(value: unknown): value is BuildingId {
  return typeof value === "string" && (BUILDING_IDS as string[]).includes(value);
}

/** 층마다 다른 방 그림 */
export type RoomKind = "home" | "meeting" | "cafe" | "lodging" | "classroom" | "hall" | "comics";

export type Floor = { floor: number; name: string; kind: RoomKind };

/** PRD v1.1 층 고르기 */
export const FLOORS: Record<"hq" | "training", Floor[]> = {
  hq: [
    { floor: 3, name: "회의실", kind: "meeting" },
    { floor: 5, name: "카페 및 라이브러리", kind: "cafe" },
    { floor: 6, name: "회의실", kind: "meeting" },
  ],
  training: [
    { floor: 1, name: "그래픽바이대신", kind: "comics" },
    { floor: 3, name: "숙소", kind: "lodging" },
    { floor: 4, name: "교육장", kind: "classroom" },
    { floor: 5, name: "강당", kind: "hall" },
  ],
};

export function findFloor(building: BuildingId, floor: number | null): Floor | null {
  if (building === "home" || floor === null) return null;
  return FLOORS[building].find((f) => f.floor === floor) ?? null;
}
