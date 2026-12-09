// 기기(localStorage)에만 저장하는 값. 서버로 보내지 않는다.
const KEYS = {
  nickname: "dsd.nickname",
  introSeen: "dsd.introSeen",
  joined: "dsd.joinedCourses",
  notify: "dsd.notify",
  pretask: "dsd.pretaskDone",
} as const;

export type NotifyState = "on" | "off";

function readMap<T>(key: string): Record<string, T> {
  try {
    const parsed = JSON.parse(read(key) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장 공간을 못 쓰는 브라우저(사생활 보호 모드 등)는 그냥 넘어간다.
  }
}

export const NICKNAME_MAX = 10;

export function getNickname(): string | null {
  const v = read(KEYS.nickname)?.trim();
  return v ? v : null;
}

export function setNickname(nickname: string) {
  write(KEYS.nickname, nickname.trim());
}

export function hasSeenIntro(): boolean {
  return read(KEYS.introSeen) === "1";
}

export function markIntroSeen() {
  write(KEYS.introSeen, "1");
}

/** 참여한 교육 id 목록 (코드 확인을 통과한 교육) */
export function getJoinedCourseIds(): string[] {
  try {
    const parsed = JSON.parse(read(KEYS.joined) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function addJoinedCourse(id: string) {
  const ids = getJoinedCourseIds();
  if (!ids.includes(id)) write(KEYS.joined, JSON.stringify([...ids, id]));
}

export function getNotifyState(id: string): NotifyState {
  return readMap<NotifyState>(KEYS.notify)[id] === "on" ? "on" : "off";
}

export function setNotifyState(id: string, state: NotifyState) {
  write(KEYS.notify, JSON.stringify({ ...readMap<NotifyState>(KEYS.notify), [id]: state }));
}

/** F9 사전 과제 완료 체크 (기기에만 저장) */
export function getPretaskDone(id: string): boolean {
  return readMap<boolean>(KEYS.pretask)[id] === true;
}

export function setPretaskDone(id: string, done: boolean) {
  write(KEYS.pretask, JSON.stringify({ ...readMap<boolean>(KEYS.pretask), [id]: done }));
}
