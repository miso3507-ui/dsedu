// 기기(localStorage)에만 저장하는 값. 서버로 보내지 않는다.
const KEYS = {
  nickname: "dsd.nickname",
  introSeen: "dsd.introSeen",
  joined: "dsd.joinedCourses",
  notify: "dsd.notify",
  pretask: "dsd.pretaskDone",
  codes: "dsd.joinedCodes",
  avatar: "dsd.avatar",
  plant: "dsd.plantWater",
  voter: "dsd.voter",
  oxPick: "dsd.oxPick",
} as const;

/** 저장한 값이 바뀌면 화면이 다시 읽도록 알리는 이벤트 이름 */
export const STORAGE_EVENT = "dsd-storage";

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
    window.dispatchEvent(new Event(STORAGE_EVENT));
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

/** 이번에 앱을 연 뒤 ① 입장에서 별명을 확인했는지 (탭·앱을 닫으면 지워져서 다음엔 다시 별명부터) */
export function hasEnteredNow(): boolean {
  try {
    return sessionStorage.getItem("dsd.entered") === "1";
  } catch {
    return true;
  }
}

export function markEnteredNow() {
  try {
    sessionStorage.setItem("dsd.entered", "1");
  } catch {
    // 저장 공간을 못 쓰면 그냥 넘어간다
  }
}

/**
 * 이번 방문에서 마지막으로 들어간 건물. 휴대폰 '뒤로 가기'처럼 ?from= 없이 마을로 와도
 * 그 건물 문 앞에서 시작하게 한다. 앱을 닫으면 지워진다.
 */
export function getLastPlace(): string | null {
  try {
    return sessionStorage.getItem("dsd.lastPlace");
  } catch {
    return null;
  }
}

export function setLastPlace(id: string) {
  try {
    sessionStorage.setItem("dsd.lastPlace", id);
  } catch {
    // 저장 공간을 못 쓰면 그냥 넘어간다
  }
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

/** 참여할 때 이 기기에서 넣은 코드. 사전 과제 진단 코드 안내에 쓴다 (서버에서 받지 않음) */
export function getJoinedCode(id: string): string | null {
  const v = readMap<string>(KEYS.codes)[id];
  return typeof v === "string" && /^\d{4,6}$/.test(v) ? v : null;
}

export function setJoinedCode(id: string, code: string) {
  write(KEYS.codes, JSON.stringify({ ...readMap<string>(KEYS.codes), [id]: code }));
}

/** 캐릭터 모습: 옷 색 번호, 머리 모양 번호 */
export type Avatar = { shirt: number; hair: number };
export const SHIRT_COUNT = 8;
export const HAIR_COUNT = 4;

function validAvatar(v: unknown): v is Avatar {
  const a = v as Avatar;
  return (
    !!a &&
    Number.isInteger(a.shirt) &&
    Number.isInteger(a.hair) &&
    a.shirt >= 0 &&
    a.shirt < SHIRT_COUNT &&
    a.hair >= 0 &&
    a.hair < HAIR_COUNT
  );
}

/** 성별 구분 없이 모든 모습을 똑같은 확률로 고른다 */
export function randomAvatar(): Avatar {
  return { shirt: Math.floor(Math.random() * SHIRT_COUNT), hair: Math.floor(Math.random() * HAIR_COUNT) };
}

export function setAvatar(avatar: Avatar) {
  write(KEYS.avatar, JSON.stringify(avatar));
}

/** 저장된 모습. 없으면 무작위로 정해 저장한다 */
export function getAvatar(): Avatar {
  try {
    const parsed = JSON.parse(read(KEYS.avatar) ?? "null");
    if (validAvatar(parsed)) return parsed;
  } catch {
    // 아래에서 새로 만든다
  }
  const a = randomAvatar();
  setAvatar(a);
  return a;
}
/** My홈 화분에 물 준 횟수 (기기에만 저장) */
export function getPlantWater(): number {
  const n = Number(read(KEYS.plant));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function setPlantWater(n: number) {
  write(KEYS.plant, String(n));
}

/** 기기 번호: OX 한 표·질문 간격을 세는 데만 쓰는 무작위 글자 (사람을 알 수 없다) */
export function getVoterId(): string {
  let v = read(KEYS.voter);
  if (!v || !/^[A-Za-z0-9-]{8,64}$/.test(v)) {
    v = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `v${Date.now()}${Math.random().toString(36).slice(2)}`;
    try {
      window.localStorage.setItem(KEYS.voter, v);
    } catch {
      // 저장 못 하면 이번만 쓴다
    }
  }
  return v;
}

/** 이번 OX 문제에서 내가 고른 답 */
export function getOxPick(round: string): boolean | null {
  try {
    const o = JSON.parse(read(KEYS.oxPick) ?? "null") as { round?: string; pick?: boolean } | null;
    return o && o.round === round && typeof o.pick === "boolean" ? o.pick : null;
  } catch {
    return null;
  }
}

export function setOxPick(round: string, pick: boolean) {
  write(KEYS.oxPick, JSON.stringify({ round, pick }));
}

/** 우체통에 부친 편지 (편지 번호와 날짜만, 열어 본 편지는 내용도 기기에 남긴다) */
export type MyLetter = {
  id: string;
  writtenOn: string;
  deliverOn: string;
  /** 편지를 여는 열쇠 (이 기기에만 있다) */
  key?: string;
  body?: string;
  opened?: boolean;
};
const LETTERS_KEY = "dsd.letters";

export function getMyLetters(): MyLetter[] {
  try {
    const v = JSON.parse(read(LETTERS_KEY) ?? "[]");
    return Array.isArray(v)
      ? v.filter((l) => l && typeof l.id === "string" && typeof l.deliverOn === "string" && typeof l.writtenOn === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveMyLetters(list: MyLetter[]) {
  write(LETTERS_KEY, JSON.stringify(list));
}

/** 자유 게시판에서 공감을 누른 쪽지 번호 (이 기기에만) */
const HEARTS_KEY = "dsd.boardHearts";
const GARDEN_KEY = "dsd.gardenDay";
/** 모두의 화분에 마지막으로 물 준 날 (한국 날짜 "YYYY-MM-DD") */
export function getGardenDay(): string | null {
  return read(GARDEN_KEY);
}
export function saveGardenDay(day: string) {
  write(GARDEN_KEY, day);
}

export function getBoardHearts(): string[] {
  try {
    const v = JSON.parse(read(HEARTS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(-300) : [];
  } catch {
    return [];
  }
}
export function saveBoardHearts(ids: string[]) {
  write(HEARTS_KEY, JSON.stringify(ids.slice(-300)));
}

/** 마을 배경음악으로 고른 곡 (꺼 두면 없음, 이 기기에만) */
const BGM_KEY = "dsd.bgm";
export function getBgm(): string | null {
  return read(BGM_KEY) || null;
}
export function saveBgm(id: string | null) {
  write(BGM_KEY, id ?? "");
}
