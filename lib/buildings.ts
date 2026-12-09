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
