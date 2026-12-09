// 기기(localStorage)에만 저장하는 값. 서버로 보내지 않는다.
const KEYS = {
  nickname: "dsd.nickname",
  introSeen: "dsd.introSeen",
  joined: "dsd.joinedCourses",
} as const;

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

/** 참여한 교육 id 목록. (3)단계에서 참여할 때 채운다. */
export function getJoinedCourseIds(): string[] {
  try {
    const parsed = JSON.parse(read(KEYS.joined) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
