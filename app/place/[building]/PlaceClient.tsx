"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Character from "@/components/Character";
import CafeLibrary, { HeldIcon, type Held } from "@/components/CafeLibrary";
import CourseCard from "@/components/CourseCard";
import ParkingNote from "@/components/ParkingNote";
import { CYBER_URL, ELIBRARY_URL } from "@/lib/parking";
import JoinBox from "@/components/JoinBox";
import MusicBox from "@/components/MusicBox";
import { stopMusic } from "@/lib/music";
import ChatBar from "@/components/ChatBar";
import RoomScene, { type RoomPose } from "@/components/RoomScene";
import ActivitySheet, { ActivityButton } from "@/components/ActivitySheet";
import { useCourses } from "@/components/useCourses";
import { useMe, type Me } from "@/components/useNickname";
import { BUILDING_NAMES, FLOORS, findFloor, type BuildingId, type Floor, type RoomKind } from "@/lib/buildings";
import type { PublicCourse } from "@/lib/courses";
import { REACTIONS, useSpace } from "@/lib/presence";
import { useFloaters } from "@/lib/useFloaters";
import { useRoomNotes } from "@/lib/useRoomNotes";
import LiveBar from "@/components/LiveBar";
import { useLive } from "@/lib/useLive";
import { useCatGame } from "@/lib/useCatGame";
import { isIos, isStandalone, pushSupported, requestPushSubscription } from "@/lib/push-client";
import {
  getJoinedCode,
  getJoinedCourseIds,
  getNotifyState,
  getPretaskDone,
  setLastPlace,
  setNotifyState,
  setPretaskDone,
  STORAGE_EVENT,
} from "@/lib/storage";
import styles from "./place.module.css";

type Props = { building: BuildingId };

export default function PlaceClient({ building }: Props) {
  const me = useMe();
  const courses = useCourses();
  // 마을로 돌아갈 때 이 건물 문 앞에서 시작하도록 기억한다
  useEffect(() => {
    setLastPlace(building);
  }, [building]);

  const cat = useCatGame();
  const live = useLive();

  if (!me) return <main className={styles.main} />;
  const bannerTop = building === "home" ? 64 : 150;
  return (
    <>
      {/* 건물 안은 층 고르기 줄 아래에 띄운다 */}
      <LiveBar view={live.view} cat={cat.game} top={bannerTop} nickname={me.nickname} vote={live.vote} ask={live.ask} />
      {building === "home" ? (
        <HomePlace me={me} courses={courses} />
      ) : (
        <HallPlace me={me} building={building} courses={courses} cat={cat} />
      )}
    </>
  );
}

type CoursesState = ReturnType<typeof useCourses>;

function TopBar({ title, building }: { title: string; building: BuildingId }) {
  return (
    <header className={styles.topbar}>
      <h1 className={styles.title}>{title}</h1>
      <Link href={`/village?from=${building}`} className="btn btnLight btnSmall">
        ← 마을
      </Link>
    </header>
  );
}

function useBubble() {
  const [bubble, setBubble] = useState<string | null>(null);
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 3000);
    return () => clearTimeout(t);
  }, [bubble]);
  return [bubble, setBubble] as const;
}

function Loading() {
  return <p className={styles.empty}>교육을 불러오고 있어요…</p>;
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className={styles.empty}>
      <p>교육을 불러오지 못했어요</p>
      <button type="button" className="btn btnSmall" onClick={retry}>
        다시 시도
      </button>
    </div>
  );
}

/* ───────── My홈 ───────── */

function HomePlace({ me, courses }: { me: Me; courses: CoursesState }) {
  const [tab, setTab] = useState<"list" | "mine">("list");
  const [openId, setOpenId] = useState<string | null>(null);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);
  const [bubble, setBubble] = useBubble();
  const [cyber, setCyber] = useState(false);

  const reloadJoined = useCallback(() => setJoinedIds(getJoinedCourseIds()), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reloadJoined();
    window.addEventListener(STORAGE_EVENT, reloadJoined);
    return () => window.removeEventListener(STORAGE_EVENT, reloadJoined);
  }, [reloadJoined]);

  const list = courses.courses;
  const mine = list.filter((c) => joinedIds.includes(c.id));
  const toggle = (id: string) => setOpenId((cur) => (cur === id ? null : id));
  const { status, retry } = courses;

  return (
    <main className={styles.main}>
      <TopBar title={BUILDING_NAMES.home} building="home" />
      <RoomScene kind="home" label="My홈 방" onSay={setBubble} onOpen={(obj) => obj === "cyber" && setCyber(true)}>
        <Character nickname={me.nickname} avatar={me.avatar} bubble={bubble} size={48} />
      </RoomScene>

      <section className={styles.panel}>
        <p className={styles.hint}>✨ {HINTS.home}</p>
        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "list"}
            className={tab === "list" ? styles.tabOn : styles.tab}
            onClick={() => setTab("list")}
          >
            교육 목록
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "mine"}
            className={tab === "mine" ? styles.tabOn : styles.tab}
            onClick={() => setTab("mine")}
          >
            내 교육
          </button>
        </div>

        <div className={styles.list}>
          {status === "loading" && list.length === 0 ? <Loading /> : null}
          {status === "error" ? <LoadError retry={retry} /> : null}

          {status !== "error" && tab === "list" ? (
            <>
              {status === "ready" && list.length === 0 ? <p className={styles.empty}>아직 열린 교육이 없어요</p> : null}
              {list.map((c) => (
                <CourseCard
                  key={c.id}
                  course={c}
                  expanded={openId === c.id}
                  onToggle={() => toggle(c.id)}
                  action={<JoinBox course={c} joined={joinedIds.includes(c.id)} onJoined={reloadJoined} />}
                />
              ))}
            </>
          ) : null}

          {status !== "error" && tab === "mine" ? (
            <>
              {status === "ready" && mine.length === 0 ? (
                <p className={styles.empty}>교육 목록에서 들을 교육을 골라 보세요</p>
              ) : null}
              {mine.map((c) => (
                <CourseCard
                  key={c.id}
                  course={c}
                  expanded={openId === c.id}
                  onToggle={() => toggle(c.id)}
                  footer={<MyCourseStatus course={c} />}
                />
              ))}
            </>
          ) : null}
        </div>
      </section>

      <ActivitySheet open={cyber} title="💻 사이버 연수원" onClose={() => setCyber(false)}>
        <div className={styles.libGuide}>
          <p>온라인 강의는 사이버 연수원에서 들을 수 있어요.</p>
          <a className={`btn ${styles.elib}`} href={CYBER_URL} target="_blank" rel="noopener noreferrer">
            💻 사이버 연수원 바로가기 ↗
          </a>
        </div>
      </ActivitySheet>
    </main>
  );
}

/** 내 교육: 알림 상태 + 사전 과제 완료 체크 */
function MyCourseStatus({ course }: { course: PublicCourse }) {
  const [notify, setNotify] = useState<"on" | "off">("off");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  // 알림 꺼짐을 누르면 다시 허용을 물어보고 켠다 (처음에 거절했다가 설정에서 켠 경우)
  async function turnOn() {
    setHint(null);
    if (isIos() && !isStandalone()) {
      setHint("아이폰은 사파리 공유 → 홈 화면에 추가 후, 그 아이콘으로 열어야 알림을 받을 수 있어요");
      return;
    }
    if (!pushSupported()) {
      setHint("이 브라우저는 알림을 못 받아요. 크롬(안드로이드)이나 홈 화면 앱(아이폰)으로 열어 주세요");
      return;
    }
    const code = getJoinedCode(course.id);
    if (!code) {
      setHint("교육 코드를 다시 넣어야 해요. 교육 목록에서 참여하기를 눌러 주세요");
      return;
    }
    setBusy(true);
    try {
      const sub = await requestPushSubscription();
      if (sub === "denied") {
        setHint(
          isIos()
            ? "아이폰 설정 → 알림 → 대신동에서 알림 허용을 켠 뒤 다시 눌러 주세요"
            : "주소창 왼쪽 자물쇠 → 권한(사이트 설정) → 알림 → 허용으로 바꾼 뒤 새로고침하고 다시 눌러 주세요",
        );
        return;
      }
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, code, subscription: sub }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setNotifyState(course.id, "on");
      setNotify("on");
    } catch (err) {
      console.error("[place] notify on", err);
      setHint("알림을 켜지 못했어요. 잠시 뒤 다시 눌러 주세요");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotify(getNotifyState(course.id));
    setDone(getPretaskDone(course.id));
  }, [course.id]);

  return (
    <>
      {notify === "on" ? (
        <span className={styles.notifyOn}>알림 켜짐</span>
      ) : (
        <button type="button" className={styles.notifyOff} onClick={turnOn} disabled={busy}>
          {busy ? "켜는 중…" : "알림 꺼짐 · 눌러서 켜기"}
        </button>
      )}
      {hint ? <span className={styles.notifyHint}>{hint}</span> : null}
      {course.pretask_title ? (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={done}
            onChange={(e) => {
              setDone(e.target.checked);
              setPretaskDone(course.id, e.target.checked);
            }}
          />
          사전 과제 완료
        </label>
      ) : null}
      <ParkingNote course={course} />
    </>
  );
}

/* ───────── 본사 · 연수원: 층 고르기 ───────── */

function HallPlace({
  me,
  building,
  courses,
  cat,
}: {
  me: Me;
  building: "hq" | "training";
  courses: CoursesState;
  cat: ReturnType<typeof useCatGame>;
}) {
  const [floorNo, setFloorNo] = useState<number | null>(null);
  const [bubble, setBubble] = useBubble();
  const [held, setHeld] = useState<Held | null>(null);
  // 앉아 있으면 빌린 책을 펼쳐 읽는다
  const [sitting, setSitting] = useState(false);
  const [sheet, setSheet] = useState<"cafe" | "library" | "libguide" | "cafeguide" | "pizza" | "comics" | "music" | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const floors = FLOORS[building];
  const name = BUILDING_NAMES[building];
  // 1층 전축에서 트는 노래. 층을 옮기거나 나가면 멈춘다
  const [song, setSong] = useState<string | null>(null);
  useEffect(() => {
    return () => stopMusic();
  }, [floorNo]);
  // 같은 층 사람들 (Realtime). 층을 고르기 전(로비)에는 아무 데도 들어가지 않는다
  const space = findFloor(building, floorNo) ? `${building}-${floorNo}` : null;
  const notes = useRoomNotes();
  // 회의실·교육장·강당: 리액션을 누르면 같은 방 모두의 화면에 이모지가 떠오른다
  const { floaters, pop } = useFloaters();
  const { peers, bubbles, update, say, react } = useSpace(space, me, undefined, pop);
  const onPose = useCallback(
    (p: RoomPose) => {
      update({ x: p.x, y: p.y, pose: p.pose });
      setSitting(p.pose === "sit");
    },
    [update],
  );
  useEffect(() => {
    update({ held });
  }, [held, update]);
  // 라이브러리에서 빌린 책은 층·건물을 옮겨도 들고 다닌다 (이 탭에서만, 기기 밖으로 보내지 않음)
  // 처음 불러오기 전에는 저장하지 않는다 (빈 손으로 덮어써 책을 잃지 않게)
  const bookLoaded = useRef(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHeld(loadBook());
  }, []);
  useEffect(() => {
    if (!bookLoaded.current) {
      bookLoaded.current = true;
      return;
    }
    saveBook(held);
  }, [held]);
  useEffect(() => {
    if (sitting && held?.kind === "book") setBubble("책을 읽고 있어요");
  }, [sitting, held, setBubble]);
  const talk = (text: string) => {
    setBubble(text);
    say(text);
  };

  // ?floor=3 으로 들어오면 층 고르기를 건너뛴다.
  useEffect(() => {
    const f = Number(new URLSearchParams(window.location.search).get("floor"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (findFloor(building, f)) setFloorNo(f);
  }, [building]);

  const choose = (f: number) => {
    setSong(null);
    setFloorNo(f);
    setHeld((h) => (h?.kind === "book" ? h : null));
    window.history.replaceState(null, "", `/place/${building}?floor=${f}`);
    scrollToTop("auto");
  };

  const inBuilding = useMemo(() => courses.courses.filter((c) => c.building === building), [courses.courses, building]);
  const floorsWithCourse = new Set(inBuilding.map((c) => c.floor));
  const current: Floor | null = findFloor(building, floorNo);

  if (!current) {
    return (
      <main className={styles.main}>
        <TopBar title={name} building={building} />
        <section className={styles.lobby}>
          <div className={styles.lobbyMe}>
            <Character nickname={me.nickname} avatar={me.avatar} size={48} />
          </div>
          <h2 className={styles.lobbyTitle}>몇 층으로 갈까요?</h2>
          <div className={styles.floorList}>
            {[...floors].reverse().map((f) => (
              <button key={f.floor} type="button" className={styles.floorButton} onClick={() => choose(f.floor)}>
                <span className={styles.floorNo}>{f.floor}층</span>
                <span className={styles.floorName}>{f.name}</span>
                {floorsWithCourse.has(f.floor) ? <span className={styles.badge}>교육 있음</span> : null}
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const here = inBuilding.filter((c) => c.floor === current.floor);
  const { status, retry } = courses;

  return (
    <main className={styles.main}>
      <TopBar title={`${name} ${current.floor}층 · ${current.name}`} building={building} />
      <nav className={styles.floorChips} aria-label="층 옮기기">
        {floors.map((f) => (
          <button
            key={f.floor}
            type="button"
            className={f.floor === current.floor ? styles.chipOn : styles.chip}
            aria-current={f.floor === current.floor}
            onClick={() => choose(f.floor)}
          >
            {f.floor}층{floorsWithCourse.has(f.floor) ? <span className={styles.dot} aria-label="교육 있음" /> : null}
          </button>
        ))}
      </nav>
      <RoomScene
        key={current.floor}
        note={notes[`${building}-${current.floor}`]}
        kind={current.kind}
        label={`${name} ${current.floor}층 ${current.name}`}
        onOpen={(obj) => obj !== "cyber" && setSheet(obj)}
        onSay={setBubble}
        onPose={onPose}
        music={song !== null}
        floaters={floaters}
        cat={
          cat.game?.status === "playing" && cat.game.place === `${building}-${current.floor}`
            ? { x: cat.game.x, y: cat.game.y }
            : null
        }
        onCat={async () => {
          if (!cat.game || cat.game.status !== "playing") return;
          const won = await cat.claim(cat.game.round, me.nickname);
          setBubble(won ? "고양이를 찾았어요! 🎉" : "아쉬워요, 한발 늦었어요");
          if (won) say("고양이를 찾았어요! 🎉");
        }}
        others={peers.map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          pose: p.pose,
          node: (
            <Character
              nickname={p.nickname}
              avatar={p.avatar}
              bubble={bubbles[p.id] ?? null}
              size={48}
              held={p.held ? <HeldIcon held={p.held} reading={p.pose === "sit"} /> : null}
            />
          ),
        }))}
      >
        <Character
          nickname={me.nickname}
          avatar={me.avatar}
          bubble={bubble}
          size={48}
          held={held ? <HeldIcon held={held} reading={sitting} /> : null}
        />
      </RoomScene>

      <section className={styles.panel}>
        {HINTS[current.kind] ? <p className={styles.hint}>✨ {HINTS[current.kind]}</p> : null}
        {held?.kind === "book" ? (
          <p className={styles.bookNote}>
            📕 빌린 책을 들고 있어요. 의자나 책상에 앉으면 읽을 수 있어요
            <button type="button" className="btn btnSmall btnLight" onClick={() => setHeld(null)}>
              반납하기
            </button>
          </p>
        ) : null}
        <div className={styles.list}>
          {status === "loading" && here.length === 0 ? <Loading /> : null}
          {status === "error" ? <LoadError retry={retry} /> : null}
          {status === "ready" && here.length === 0 ? (
            <p className={styles.empty}>이 층에서 열리는 교육이 없어요</p>
          ) : null}
          {status !== "error" ? here.map((c) => <CourseCard key={c.id} course={c} expanded />) : null}
        </div>
        <div className={styles.greet}>
          <p className={styles.people}>
            {peers.length > 0 ? `이 층에 지금 ${peers.length + 1}명이 있어요` : "이 층에는 지금 나 혼자예요"}
          </p>
          <ChatBar onSend={talk} />
          {/* 작은 인사하기 옆에 리액션 버튼 (모든 층) */}
          <div className={styles.reactions} role="group" aria-label="리액션 보내기">
            <button
              type="button"
              className={`btn btnLight btnSmall ${styles.greetSmall}`}
              onClick={() => talk("안녕하세요!")}
            >
              인사하기
            </button>
            {REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                className={styles.reaction}
                aria-label={`${e} 보내기`}
                onClick={() => {
                  if (react(e)) pop(e);
                }}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      </section>

      <ActivitySheet
        open={sheet !== null}
        title={
          sheet === "cafeguide"
            ? "☕ 카페 이용 방법"
            : sheet === "libguide"
            ? "📚 라이브러리 이용 방법"
            : sheet === "library"
            ? "The Library"
            : sheet === "pizza"
              ? "피자"
              : sheet === "comics"
                ? "만화책 빌리기"
                : sheet === "music"
                  ? "노래 듣기"
                  : "카페"
        }
        onClose={closeSheet}
      >
        {sheet === "cafeguide" ? (
          <CafeGuide />
        ) : sheet === "libguide" ? (
          <LibraryGuide />
        ) : sheet === "music" ? (
          <MusicBox
            playing={song}
            onChange={(id, message) => {
              setSong(id);
              setSheet(null);
              if (message) setBubble(message);
              scrollToTop("smooth");
            }}
          />
        ) : sheet ? (
          <>
            <CafeLibrary
              show={sheet}
              onPick={(h, message) => {
                setSheet(null);
                setHeld(h);
                setBubble(message);
                scrollToTop("smooth");
              }}
            />
            {sheet === "library" ? <ELibraryLink /> : null}
          </>
        ) : null}
        {held ? (
          <ActivityButton
            onClick={() => {
              setSheet(null);
              setHeld(null);
            }}
          >
            들고 있는 것 내려놓기
          </ActivityButton>
        ) : null}
      </ActivitySheet>
    </main>
  );
}

const BOOK_KEY = "dsd.heldBook";

function loadBook(): Held | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(BOOK_KEY) ?? "null");
    return v && v.kind === "book" && typeof v.color === "string" ? { kind: "book", color: v.color } : null;
  } catch {
    return null;
  }
}

function saveBook(held: Held | null) {
  try {
    if (held?.kind === "book") sessionStorage.setItem(BOOK_KEY, JSON.stringify(held));
    else sessionStorage.removeItem(BOOK_KEY);
  } catch {
    /* 저장 못 해도 이 화면에서는 계속 들고 있다 */
  }
}

/** 본사 5층 카페 이용 방법 (CAFE 간판 아래 팻말). 내용은 담당자에게 받은 것만 쓴다 */
function CafeGuide() {
  return (
    <div className={styles.libGuide}>
      <p>
        📱 <b>커피콘 App</b>을 통해 주문해 주세요.
      </p>
    </div>
  );
}

/** 본사 5층 라이브러리 이용 안내 (책장 옆 팻말) */
function LibraryGuide() {
  return (
    <div className={styles.libGuide}>
      <p>
        📚 <b>대여</b>: 1인 최대 <b>5권</b>, <b>14일</b>간
      </p>
      <p>
        🏷️ <b>방법</b>: 6층 사서데스크 <b>무인 도서 대출·반납기</b>를 이용해 주세요
      </p>
      <p>
        📱 <b>전자책 대여</b>: 1인 최대 <b>3권</b>
      </p>
      <p>
        ✍️ <b>리뷰</b> 작성은 <b>0.3학점</b>을 받아요
      </p>
      <p className={styles.libGuideNote}>자세한 이용 방법은 회사 내부망에서 확인해 주세요.</p>
      <ELibraryLink />
    </div>
  );
}

/** 본사 5층 라이브러리: 회사 교보 전자도서관 바로가기 */
function ELibraryLink() {
  return (
    <a className={`btn ${styles.elib}`} href={ELIBRARY_URL} target="_blank" rel="noopener noreferrer">
      📱 전자도서관 바로가기 ↗
    </a>
  );
}

/** 방 아래 안내: 눌러서 쓰는 가구가 있는 방만 */
const HINTS: Partial<Record<RoomKind, string>> = {
  home: "침대, 책상, 노트북, 화분을 눌러 보세요",
  lodging: "반짝이는 침대를 누르면 누워요",
  comics: "의자, 책장, 피자 가게, 전축을 눌러 보세요",
  meeting: "반짝이는 책상을 누르면 앉아요",
  classroom: "반짝이는 책상을 누르면 앉아요",
  hall: "반짝이는 의자를 누르면 앉아요",
  cafe: "카운터, 책장, 이용 방법 팻말을 눌러 보세요",
};

/** 화면 맨 위로. 스크롤은 창이 아니라 휴대폰 폭 틀(.phone) 안에서 일어난다 */
function scrollToTop(behavior: ScrollBehavior) {
  document.querySelector("main")?.scrollIntoView({ block: "start", behavior });
}
