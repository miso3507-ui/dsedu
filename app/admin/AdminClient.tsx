"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BOARD_KEEP_TEXT, type BoardPost } from "@/lib/board";
import { BUILDING_NAMES, FLOORS } from "@/lib/buildings";
import type { CourseInput } from "@/lib/course-input";
import QuestionArchive from "@/components/QuestionArchive";
import { formatCourseWhen, kstDateKey, TZ } from "@/lib/date";
import { BANNER_DEFAULT, BANNER_ROWS, BOARD_ROOMS, NOTE_MAX, type NoteRow, type RoomNotes } from "@/lib/room-notes";
import { NOTICE_MAX } from "@/lib/course-notices";
import { CAT_PLACES, HINT_MAX, WINNER_SHOW_MS, catPlaceLabel, type CatGame } from "@/lib/cat";
import {
  ANSWER_MAX,
  BOARD_MAX,
  GAME_MAX,
  gameWinners,
  OX_AUTO_CHOICES,
  OX_MAX,
  revealLeft,
  TIMER_LABEL_MAX,
  timeLeft,
  timerVisible,
  type LiveQuestion,
  type LiveView,
} from "@/lib/live";
import { isIos, isStandalone, pushSupported, requestPushSubscription } from "@/lib/push-client";
import styles from "./admin.module.css";

type AdminCourse = {
  id: string;
  title: string;
  code: string;
  starts_at: string;
  ends_at: string;
  building: "hq" | "training";
  floor: number | null;
  room: string;
  topic: string | null;
  pretask_title: string | null;
  pretask_url: string | null;
  pretask_due: string | null;
  meal: string | null;
};

type View =
  | { name: "loading" }
  | { name: "login" }
  | { name: "list" }
  | { name: "edit"; course: AdminCourse | null }
  | { name: "error" };

const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const EMPTY: CourseInput = {
  title: "",
  date: "",
  start: "09:00",
  end: "17:00",
  building: "hq",
  floor: 3,
  room: "3층 회의실",
  topic: "",
  pretask_title: "",
  pretask_url: "",
  pretask_due: "",
  meal: "",
};

function toInput(c: AdminCourse): CourseInput {
  return {
    title: c.title,
    date: kstDateKey(new Date(c.starts_at)),
    start: hmFmt.format(new Date(c.starts_at)),
    end: hmFmt.format(new Date(c.ends_at)),
    building: c.building,
    floor: c.floor ?? FLOORS[c.building][0].floor,
    room: c.room,
    topic: c.topic ?? "",
    pretask_title: c.pretask_title ?? "",
    pretask_url: c.pretask_url ?? "",
    pretask_due: c.pretask_due ?? "",
    meal: c.meal ?? "",
  };
}

const floorRoom = (building: "hq" | "training", floor: number) =>
  `${floor}층 ${FLOORS[building].find((f) => f.floor === floor)?.name ?? ""}`.trim();

const isEnded = (c: AdminCourse) => new Date(c.ends_at) < new Date();

export default function AdminClient() {
  const [view, setView] = useState<View>({ name: "loading" });
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // 지난 교육은 접어 두고, 누를 때만 펼친다
  const [showEnded, setShowEnded] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/courses", { cache: "no-store" });
      if (res.status === 401) return setView({ name: "login" });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { courses: AdminCourse[] };
      setCourses(json.courses);
      setView({ name: "list" });
    } catch {
      setView({ name: "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => null);
    setCourses([]);
    setView({ name: "login" });
  }

  async function remove(c: AdminCourse) {
    const warn = isEnded(c)
      ? "지우면 되돌릴 수 없어요."
      : "아직 끝나지 않은 교육이에요. 직원 화면에서도 사라지고, 신청한 알림도 가지 않아요. 지우면 되돌릴 수 없어요.";
    if (!window.confirm(`"${c.title}" (${formatCourseWhen(c.starts_at, c.ends_at)})\n이 교육을 삭제할까요?\n\n${warn}`)) return;
    setNotice(null);
    setDeleting(c.id);
    try {
      const res = await fetch(`/api/admin/courses/${c.id}`, { method: "DELETE" });
      if (res.status === 401) return setView({ name: "login" });
      // 404는 다른 기기에서 이미 지운 것이라 목록에서만 뺀다
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      setCourses((list) => list.filter((x) => x.id !== c.id));
      setNotice(`"${c.title}" 교육을 삭제했어요`);
    } catch {
      window.alert("삭제하지 못했어요. 잠시 뒤에 다시 해 주세요");
    } finally {
      setDeleting(null);
    }
  }

  // 앞으로 열릴 교육은 가까운 날부터, 지난 교육은 최근 것부터 (서버는 늦은 날부터 준다)
  const upcoming = courses.filter((c) => !isEnded(c)).reverse();
  const ended = courses.filter(isEnded);

  const courseCard = (c: AdminCourse) => (
    <article key={c.id} className={`bubble ${styles.card}`}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{c.title}</h2>
        <span className={styles.code}>코드 {c.code}</span>
      </div>
      <p className={styles.meta}>{formatCourseWhen(c.starts_at, c.ends_at)}</p>
      <p className={styles.meta}>
        {BUILDING_NAMES[c.building]} {c.room}
      </p>
      {isEnded(c) ? <p className={styles.ended}>끝난 교육</p> : null}
      <div className={styles.cardActions}>
        <button
          type="button"
          className="btn btnLight btnSmall"
          onClick={() => {
            setNotice(null);
            setView({ name: "edit", course: c });
          }}
        >
          수정
        </button>
        <button
          type="button"
          className={`btn btnLight btnSmall ${styles.danger}`}
          disabled={deleting !== null}
          onClick={() => remove(c)}
        >
          {deleting === c.id ? "삭제하고 있어요…" : "삭제"}
        </button>
      </div>
      {isEnded(c) ? null : (
        <NoticeBox courseId={c.id} title={c.title} onLoggedOut={() => setView({ name: "login" })} />
      )}
    </article>
  );

  return (
    <main className={styles.main}>
      <header className={styles.topbar}>
        <h1 className={styles.title}>관리자 모드</h1>
        {view.name === "list" || view.name === "edit" ? (
          <button type="button" className="btn btnLight btnSmall" onClick={logout}>
            나가기
          </button>
        ) : null}
      </header>

      {view.name === "loading" ? <p className={styles.center}>불러오고 있어요…</p> : null}
      {view.name === "error" ? (
        <div className={styles.center}>
          <p>불러오지 못했어요</p>
          <button type="button" className="btn btnSmall" onClick={load}>
            다시 시도
          </button>
        </div>
      ) : null}
      {view.name === "login" ? <Login onDone={load} /> : null}

      {view.name === "list" ? (
        <section className={styles.body}>
          {notice ? (
            <p className={`bubble ${styles.notice}`} role="status">
              {notice}
            </p>
          ) : null}
          <button
            type="button"
            className={`btn ${styles.full}`}
            onClick={() => {
              setNotice(null);
              setView({ name: "edit", course: null });
            }}
          >
            새 교육 추가
          </button>
          <nav className={styles.jumps} aria-label="바로 가기">
            {[
              ["admin-board", "📝 게시판 쪽지"],
              ["admin-banner", "🚩 플래카드"],
              ["admin-notes", "칠판 한마디"],
              ["admin-live", "강의 도우미"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={styles.jump}
                onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                {label}
              </button>
            ))}
          </nav>
          {courses.length === 0 ? <p className={styles.center}>아직 넣은 교육이 없어요</p> : null}
          {courses.length > 0 && upcoming.length === 0 ? (
            <p className={styles.center}>앞으로 열릴 교육이 없어요</p>
          ) : null}
          {upcoming.map(courseCard)}
          {ended.length > 0 ? (
            <button
              type="button"
              className={`btn btnLight btnSmall ${styles.full}`}
              aria-expanded={showEnded}
              onClick={() => setShowEnded((v) => !v)}
            >
              {showEnded ? "지난 교육 접기" : `지난 교육 ${ended.length}개 보기`}
            </button>
          ) : null}
          {showEnded ? ended.map(courseCard) : null}
          <div id="admin-live" className={styles.anchor}>
            <LiveHelper onLoggedOut={() => setView({ name: "login" })} />
          </div>
          <CatHunt onLoggedOut={() => setView({ name: "login" })} />
          <TestPush onLoggedOut={() => setView({ name: "login" })} />
          <div id="admin-board" className={styles.anchor}>
            <BoardAdmin onLoggedOut={() => setView({ name: "login" })} />
          </div>
          <div id="admin-banner" className={styles.anchor}>
          <NotesCard
            title="🚩 마을 입구 플래카드"
            meta={`마을 아래쪽 입구 아치에 보여요. 큰 글씨를 비우면 "${BANNER_DEFAULT}"이 보여요.`}
            rows={BANNER_ROWS}
            done={["플래카드를 바꿨어요", "지웠어요"]}
            onLoggedOut={() => setView({ name: "login" })}
          />
          </div>
          <div id="admin-notes" className={styles.anchor}>
          <NotesCard
            title="칠판 한마디"
            meta={`회의실·교육장·강당 칠판에 보여요. 비우고 저장하면 지워져요. (${NOTE_MAX}자까지)`}
            rows={BOARD_ROOMS.map((r) => ({ ...r, max: NOTE_MAX, placeholder: "예: 오늘도 화이팅!" }))}
            done={["칠판에 썼어요", "칠판을 지웠어요"]}
            onLoggedOut={() => setView({ name: "login" })}
          />
          </div>
        </section>
      ) : null}

      {view.name === "edit" ? (
        <CourseForm
          course={view.course}
          onCancel={() => setView({ name: "list" })}
          onSaved={(saved, wasNew) => {
            setNotice(
              wasNew
                ? `"${saved.title}"을 넣었어요. 교육 코드는 ${saved.code}예요. 쪽지에 적어 주세요`
                : `"${saved.title}"을 고쳤어요. 교육 코드는 ${saved.code}예요`,
            );
            load();
          }}
          onLoggedOut={() => setView({ name: "login" })}
        />
      ) : null}
    </main>
  );
}

/** 담당자 공지: 이 교육에 알림을 켠 기기 모두에게 한 줄을 바로 보낸다 */
function NoticeBox({ courseId, title, onLoggedOut }: { courseId: string; title: string; onLoggedOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ today: number; devices: number } | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const url = `/api/admin/courses/${courseId}/notice`;

  async function openBox() {
    setOpen(true);
    setMsg(null);
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) return onLoggedOut();
      if (!res.ok) throw new Error(String(res.status));
      setInfo((await res.json()) as { today: number; devices: number });
    } catch {
      setMsg("공지 기록을 불러오지 못했어요. DB에 0005 표를 넣었는지 확인해 주세요");
    }
  }

  async function send() {
    const message = text.replace(/\s+/g, " ").trim();
    if (!message) return setMsg("보낼 내용을 써 주세요");
    const who = info ? `알림을 켠 ${info.devices}대` : "참여자";
    if (!window.confirm(`"${title}" ${who}에 지금 보낼까요?\n\n📢 ${message}`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json().catch(() => ({}))) as {
        sent?: number;
        today?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? String(res.status));
      setText("");
      setInfo((i) => (i ? { ...i, today: json.today ?? i.today + 1 } : i));
      setMsg(`${json.sent ?? 0}대에 보냈어요. 직원 교육 카드에도 📢로 보여요`);
    } catch (err) {
      setMsg(
        err instanceof Error && err.message.length > 3 ? err.message : "보내지 못했어요. 잠시 뒤 다시 눌러 주세요",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btnSmall" onClick={openBox}>
        📢 공지 보내기
      </button>
    );
  }
  return (
    <div className={styles.noteRow}>
      <span className={styles.noteLabel}>
        📢 급한 공지 (알림 켠 {info ? `${info.devices}대` : "…"} · 오늘 보낸 공지 {info ? `${info.today}개` : "…"})
      </span>
      <div className={styles.noteInput}>
        <input
          className={styles.input}
          value={text}
          maxLength={NOTICE_MAX}
          placeholder="장소가 3층 회의실로 바뀌었어요"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" className="btn btnSmall" onClick={send} disabled={busy}>
          {busy ? "보내는 중…" : "보내기"}
        </button>
      </div>
      {info && info.today >= 2 ? (
        <p className={styles.meta}>오늘 벌써 {info.today}번 보냈어요. 꼭 필요한 것만 보내 주세요</p>
      ) : null}
      {msg ? <p className={styles.meta}>{msg}</p> : null}
      <button type="button" className="btn btnLight btnSmall" onClick={() => setOpen(false)}>
        닫기
      </button>
    </div>
  );
}

type QuizItem = { q: string; a: boolean };
const QUIZ_KEY = "dsd.admin.oxList";
const QUIZ_AUTO_KEY = "dsd.admin.oxAuto";
const QUIZ_AUTONEXT_KEY = "dsd.admin.oxAutoNext";
/** 정답을 보여 준 뒤 다음 문제를 내기까지 (초) */
const NEXT_GAP_SECS = 6;

/**
 * OX 게임: 몇 문제 낼지 정하면 그 수만큼 빈칸이 생기고, 문제와 정답을 한꺼번에 적어 둔다.
 * 게임을 시작하면 [▶ N번 문제 내기] → [✅ 정답 공개]만 누르며 바로바로 낸다. 적어 둔 문제는 이 기기에만 저장된다.
 */
function QuizQueue({
  quiz,
  next,
  ox,
  busy,
  game,
  onChange,
  onSend,
  onReveal,
  onGame,
  auto,
  onAuto,
  autoNext,
  onAutoNext,
}: {
  quiz: QuizItem[];
  next: number;
  ox: LiveView["ox"];
  busy: boolean;
  game: LiveView["game"];
  onChange: (list: QuizItem[], next: number) => void;
  onSend: (i: number) => void;
  onReveal: (a: boolean) => void;
  onGame: () => void;
  auto: number;
  onAuto: (n: number) => void;
  autoNext: boolean;
  onAutoNext: (on: boolean) => void;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = ox?.status === "open" ? revealLeft(ox.revealAt, now) : null;
  const autoPick = (
    <>
      <label className={styles.gameStart}>
        ⏱ 정답 자동 공개
        <select className={styles.input} value={auto} onChange={(e) => onAuto(Number(e.target.value))}>
          {OX_AUTO_CHOICES.map((n) => (
            <option key={n} value={n}>
              {n ? `문제 내고 ${n}초 뒤` : "끄기 (직접 공개)"}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.autoNext}>
        <input type="checkbox" checked={autoNext} onChange={(e) => onAutoNext(e.target.checked)} />
        ⏭ 정답 보여 주고 {NEXT_GAP_SECS}초 뒤 다음 문제 자동으로 (마지막 문제 뒤에는 결과 발표)
      </label>
      {autoNext ? <p className={styles.meta}>자동으로 넘기려면 이 관리자 화면을 켜 둔 채로 두세요.</p> : null}
    </>
  );
  const playing = game?.status === "playing";
  const count = quiz.length;
  const filled = count > 0 && quiz.every((x) => x.q.trim());
  const sentIdx = next - 1;
  const current = sentIdx >= 0 && quiz[sentIdx] && ox?.question === quiz[sentIdx].q ? quiz[sentIdx] : null;
  const setCount = (n: number) => {
    const size = Math.max(1, Math.min(GAME_MAX, Math.round(n) || 1));
    const list = quiz.slice(0, size);
    while (list.length < size) list.push({ q: "", a: true });
    onChange(list, Math.min(next, size));
  };
  const setItem = (i: number, item: QuizItem) =>
    onChange(
      quiz.map((x, j) => (j === i ? item : x)),
      next,
    );

  // 게임 중: 바로바로 내기
  if (playing) {
    return (
      <div className={styles.quizBox}>
        {count ? (
          <>
            <div className={styles.liveButtons}>
              {current && ox?.status === "open" ? (
                <button type="button" className="btn" disabled={busy} onClick={() => onReveal(current.a)}>
                  ✅ {next}번 정답 공개 ({current.a ? "O" : "X"}){left !== null ? ` · ${left}초 뒤 자동` : ""}
                </button>
              ) : next < count ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy || !quiz[next].q.trim()}
                  onClick={() => onSend(next)}
                >
                  ▶ {next + 1}번 문제 내기
                </button>
              ) : (
                <p className={styles.meta}>적어 둔 문제를 다 냈어요</p>
              )}
              {next > 0 && next <= count ? (
                <button type="button" className="btn btnLight" onClick={() => onAutoNext(!autoNext)}>
                  {autoNext ? "⏸ 잠시 멈춤" : "▶ 이어서 자동 진행"}
                </button>
              ) : null}
            </div>
            {next > 0 && !autoNext ? (
              <p className={styles.meta}>
                ⏸ 멈춰 있어요. 다음 문제가 저절로 나가지 않아요. [▶ 이어서 자동 진행]을 누르면 정답 공개 {NEXT_GAP_SECS}초 뒤
                다음 문제가 나가요
              </p>
            ) : null}
            {autoPick}
            {next < count && ox?.status !== "open" ? (
              <p className={styles.meta}>
                다음 {next + 1}번: {quiz[next].q} (정답 {quiz[next].a ? "O" : "X"})
              </p>
            ) : null}
            <ol className={styles.quizList}>
              {quiz.map((item, i) => (
                <li key={i} className={i < next ? styles.quizDone : undefined}>
                  <span className={styles.quizText}>{item.q}</span>
                  <span className={styles.meta}>{item.a ? "O" : "X"}</span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className={styles.meta}>아래 칸에 문제를 하나씩 적어 내 주세요</p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.quizBox}>
      <span className={styles.gameStart}>
        🏁 <b>몇 문제 낼까요?</b>
        <input
          className={styles.input}
          type="number"
          min={1}
          max={GAME_MAX}
          inputMode="numeric"
          aria-label="문제 수"
          value={count || ""}
          placeholder="5"
          onChange={(e) => setCount(Number(e.target.value))}
        />
        문제
      </span>
      {count ? (
        <>
          <ol className={styles.quizList}>
            {quiz.map((item, i) => (
              <li key={i}>
                <input
                  className={styles.input}
                  value={item.q}
                  maxLength={OX_MAX}
                  placeholder={`${i + 1}번 문제`}
                  aria-label={`${i + 1}번 문제`}
                  onChange={(e) => setItem(i, { ...item, q: e.target.value })}
                />
                <button
                  type="button"
                  className={`btn btnSmall ${item.a ? "" : "btnLight"}`}
                  aria-pressed={item.a}
                  onClick={() => setItem(i, { ...item, a: true })}
                >
                  O
                </button>
                <button
                  type="button"
                  className={`btn btnSmall ${item.a ? "btnLight" : ""}`}
                  aria-pressed={!item.a}
                  onClick={() => setItem(i, { ...item, a: false })}
                >
                  X
                </button>
              </li>
            ))}
          </ol>
          <p className={styles.meta}>
            정답 칸(진하게 보이는 쪽)을 골라 두세요. 적은 문제는 <b>이 기기의 이 브라우저에만</b> 남아요. 다른 기기에서
            적었다면 그 기기에서 게임을 시작해 주세요
          </p>
          {autoPick}
          <div className={styles.liveButtons}>
            <button
              type="button"
              className="btn"
              disabled={busy || !filled || (!!ox && ox.status === "open")}
              onClick={onGame}
            >
              🏁 {count}문제로 게임 시작
            </button>
            <button
              type="button"
              className="btn btnLight btnSmall"
              onClick={() => window.confirm("적어 둔 문제를 모두 지울까요?") && onChange([], 0)}
            >
              모두 지우기
            </button>
          </div>
          {!filled ? <p className={styles.meta}>빈칸을 다 채우면 시작할 수 있어요</p> : null}
        </>
      ) : (
        <button type="button" className="btn btnSmall" onClick={() => setCount(5)}>
          5문제 칸 만들기
        </button>
      )}
    </div>
  );
}

/** 숨은 고양이 찾기: 숨길 곳·힌트를 골라 시작하고, 찾은 사람을 본다 */
/** 강의 도우미: 쉬는 시간 타이머 · OX 퀴즈 · 질문함 */
function LiveHelper({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [view, setView] = useState<LiveView | null>(null);
  const [list, setList] = useState<LiveQuestion[]>([]);
  const [minutes, setMinutes] = useState("10");
  const [label, setLabel] = useState("");
  const [question, setQuestion] = useState("");
  // 미리 넣어 둔 OX 문제 (이 기기에만 저장) · 다음에 낼 번호
  const [quiz, setQuiz] = useState<QuizItem[]>([]);
  const [quizNext, setQuizNext] = useState(0);
  const [autoSecs, setAutoSecs] = useState(20);
  const [autoNext, setAutoNext] = useState(true);
  // 질문을 보관함으로 옮길 때마다 올려서, 펼쳐 둔 보관함을 다시 읽게 한다
  const [archiveVersion, setArchiveVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const apply = useCallback((json: { view?: LiveView; questions?: LiveQuestion[] }) => {
    if (json.view) setView(json.view);
    if (json.questions) setList(json.questions);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/live", { cache: "no-store" });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json()) as {
        view?: LiveView;
        questions?: LiveQuestion[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error);
      apply(json);
    } catch (err) {
      setMsg(err instanceof Error && err.message ? err.message : "불러오지 못했어요");
    }
  }, [onLoggedOut, apply]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUIZ_KEY) ?? "null") as { list?: QuizItem[]; next?: number } | null;
      const list = Array.isArray(saved?.list)
        ? saved.list.filter((x) => typeof x?.q === "string" && typeof x?.a === "boolean")
        : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuiz(list);
      setQuizNext(typeof saved?.next === "number" ? saved.next : 0);
      const a = Number(localStorage.getItem(QUIZ_AUTO_KEY) ?? "20");
      if ((OX_AUTO_CHOICES as readonly number[]).includes(a)) setAutoSecs(a);
      setAutoNext(localStorage.getItem(QUIZ_AUTONEXT_KEY) !== "0");
    } catch {
      // 처음이거나 망가진 값
    }
  }, []);

  function saveQuiz(list: QuizItem[], next: number) {
    setQuiz(list);
    setQuizNext(next);
    try {
      localStorage.setItem(QUIZ_KEY, JSON.stringify({ list, next }));
    } catch {
      // 저장 못 해도 이번 화면에서는 쓴다
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 5_000);
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(t);
      clearInterval(tick);
    };
  }, [load]);

  async function sendQuiz(i: number) {
    const body = autoSecs
      ? { action: "ox_start", question: quiz[i].q, answer: quiz[i].a, seconds: autoSecs }
      : { action: "ox_start", question: quiz[i].q };
    if (await act(body)) saveQuiz(quiz, i + 1);
  }

  // 자동 진행: 게임 중 정답이 공개되면 잠깐 보여 주고 다음 문제를 낸다. 마지막 문제 뒤에는 결과 발표
  const autoRef = useRef<{ send: (i: number) => void; end: () => void }>({ send: () => {}, end: () => {} });
  useEffect(() => {
    autoRef.current = {
      send: (i) => void sendQuiz(i),
      end: () => void act({ action: "game_end" }),
    };
  });
  const oxNow = view?.ox ?? null;
  const gameNow = view?.game ?? null;
  const lastSent = quizNext > 0 ? quiz[quizNext - 1] : undefined;
  const readyForNext =
    autoNext &&
    gameNow?.status === "playing" &&
    oxNow?.status === "revealed" &&
    !!lastSent &&
    oxNow.question === lastSent.q;
  useEffect(() => {
    if (!readyForNext) return;
    const t = setTimeout(() => {
      if (quizNext < quiz.length) autoRef.current.send(quizNext);
      else autoRef.current.end();
    }, NEXT_GAP_SECS * 1000);
    return () => clearTimeout(t);
  }, [readyForNext, quizNext, quiz.length]);

  async function act(body: object, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return false;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        onLoggedOut();
        return false;
      }
      const json = (await res.json().catch(() => ({}))) as {
        view?: LiveView;
        questions?: LiveQuestion[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "server");
      apply(json);
      return true;
    } catch (err) {
      setMsg(
        err instanceof Error && err.message !== "server" ? err.message : "하지 못했어요. 잠시 뒤 다시 눌러 주세요",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  const timerOn = now > 0 && view?.timer && timerVisible(view.timer, now);
  const left = view?.timer ? timeLeft(view.timer.endsAt, now) : null;
  const ox = view?.ox ?? null;
  const visible = list.filter((q) => !q.hidden);
  const onBoard = new Set((view?.board ?? []).map((b) => b.id));
  const game = view?.game ?? null;

  return (
    <article className={`bubble ${styles.card}`}>
      <h2 className={styles.cardTitle}>🎤 강의 도우미</h2>
      <p className={styles.meta}>
        강의장 큰 화면(TV·노트북)에 <b>전광판</b>을 띄워 두고 쓰세요. 휴대폰 알림은 가지 않고, 직원 화면 위 작은 칩과
        전광판에만 보여요.
      </p>
      <a className="btn btnSmall" href="/board" target="_blank" rel="noopener">
        📺 전광판 열기 (새 창)
      </a>
      {msg ? <p className={styles.error}>{msg}</p> : null}

      <h3 className={styles.liveTitle}>⏰ 쉬는 시간 타이머</h3>
      {timerOn && view?.timer ? (
        <div className={styles.liveRow}>
          <p className={styles.meta}>
            {view.timer.label} · {left ? `${left} 남았어요` : "끝났어요 (5분 동안 '돌아와 주세요'가 보여요)"}
          </p>
          <button
            type="button"
            className="btn btnLight btnSmall"
            disabled={busy}
            onClick={() => act({ action: "timer_stop" })}
          >
            멈추기
          </button>
        </div>
      ) : (
        <div className={styles.noteRow}>
          <label className={styles.noteLabel} htmlFor="live-min">
            몇 분
          </label>
          <input
            id="live-min"
            className={styles.input}
            type="number"
            min={1}
            max={60}
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
          <label className={styles.noteLabel} htmlFor="live-label">
            이름 (선택)
          </label>
          <input
            id="live-label"
            className={styles.input}
            value={label}
            maxLength={TIMER_LABEL_MAX}
            placeholder="쉬는 시간"
            onChange={(e) => setLabel(e.target.value)}
          />
          <button
            type="button"
            className="btn btnSmall"
            disabled={busy}
            onClick={async () => {
              if (
                await act({
                  action: "timer_start",
                  minutes: Number(minutes),
                  label,
                })
              )
                setLabel("");
            }}
          >
            시작
          </button>
        </div>
      )}

      <h3 className={styles.liveTitle}>🅾️❌ OX 퀴즈</h3>
      {game ? (
        <div className={styles.gameBox}>
          <p className={styles.meta}>
            🏁{" "}
            <b>OX 게임 {game.status === "done" ? "결과 발표함" : `진행 중 · ${game.current}/${game.total}번째 문제`}</b>{" "}
            · 정답 공개 {game.revealed}개
          </p>
          {game.ranking.length ? (
            <p className={styles.meta}>
              순위:{" "}
              {game.ranking
                .slice(0, 10)
                .map((r) => `${r.rank}등 ${r.nickname}(${r.score})`)
                .join(" · ")}
            </p>
          ) : null}
          {game.status === "done" ? (
            <p className={styles.meta}>
              🏆 {gameWinners(game).perfect ? "다 맞힌 사람" : "1등"}: {gameWinners(game).names.join(", ") || "없음"}
            </p>
          ) : null}
          <div className={styles.liveButtons}>
            {game.status === "playing" ? (
              <button
                type="button"
                className="btn btnSmall"
                disabled={busy}
                onClick={() => act({ action: "game_end" }, "지금까지 점수로 결과를 발표할까요?")}
              >
                🏆 결과 발표
              </button>
            ) : null}
            <button
              type="button"
              className="btn btnLight btnSmall"
              disabled={busy}
              onClick={() => act({ action: "game_close" }, "게임을 닫을까요? 화면에서 점수·결과와 마지막 문제가 사라져요")}
            >
              게임 닫기
            </button>
          </div>
        </div>
      ) : null}
      <QuizQueue
        quiz={quiz}
        next={quizNext}
        ox={ox}
        busy={busy}
        game={game}
        onChange={saveQuiz}
        auto={autoSecs}
        onAuto={(n) => {
          setAutoSecs(n);
          try {
            localStorage.setItem(QUIZ_AUTO_KEY, String(n));
          } catch {
            // 이번 화면에서만
          }
        }}
        autoNext={autoNext}
        onAutoNext={(on) => {
          setAutoNext(on);
          try {
            localStorage.setItem(QUIZ_AUTONEXT_KEY, on ? "1" : "0");
          } catch {
            // 이번 화면에서만
          }
        }}
        onSend={sendQuiz}
        onReveal={(a) => act({ action: "ox_reveal", answer: a })}
        onGame={() =>
          act(
            { action: "game_start", total: quiz.length },
            `이 ${quiz.length}문제로 OX 게임을 시작할까요?\n\n${quiz.map((x, i) => `${i + 1}. ${x.q} (${x.a ? "O" : "X"})`).join("\n")}\n\n정답을 공개한 문제마다 점수가 쌓여요`,
          ).then((ok) => {
            if (ok) saveQuiz(quiz, 0);
          })
        }
      />
      {ox ? (
        <>
          <p className={styles.meta}>
            <b>{ox.question}</b> · O {ox.o}명 · X {ox.x}명
            {ox.answer !== null ? ` · 정답 ${ox.answer ? "O" : "X"} 공개함` : " · 고르는 중"}
          </p>
          {ox.winners?.length ? <p className={styles.meta}>🏆 맞힌 사람: {ox.winners.join(", ")}</p> : null}
          <div className={styles.liveButtons}>
            {ox.status === "open" ? (
              <>
                <button
                  type="button"
                  className="btn btnSmall"
                  disabled={busy}
                  onClick={() => act({ action: "ox_reveal", answer: true }, "정답을 O로 공개할까요?")}
                >
                  정답 O
                </button>
                <button
                  type="button"
                  className="btn btnSmall"
                  disabled={busy}
                  onClick={() => act({ action: "ox_reveal", answer: false }, "정답을 X로 공개할까요?")}
                >
                  정답 X
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="btn btnLight btnSmall"
              disabled={busy}
              onClick={() => act({ action: "ox_stop" })}
            >
              {ox.status === "open" || quizNext >= quiz.length ? "문제 내리기" : "다음 문제 준비"}
            </button>
          </div>
        </>
      ) : (
        <div className={styles.noteRow}>
          <label className={styles.noteLabel} htmlFor="live-ox">
            문제 ({OX_MAX}자)
          </label>
          <input
            id="live-ox"
            className={styles.input}
            value={question}
            maxLength={OX_MAX}
            placeholder="연말정산 서류 제출 마감은 1월이다"
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button
            type="button"
            className="btn btnSmall"
            disabled={busy || !question.trim()}
            onClick={async () => {
              if (await act({ action: "ox_start", question })) setQuestion("");
            }}
          >
            문제 내기
          </button>
        </div>
      )}

      <h3 className={styles.liveTitle}>🙋 질문함</h3>
      <div className={styles.liveRow}>
        <p className={styles.meta}>
          {view?.qOpen
            ? "질문 받는 중이에요. 끝나면 [질문 마치기]를 눌러 주세요"
            : visible.length
              ? "새 질문은 막혀 있고, 받은 질문은 아직 보여요"
              : "지금은 질문을 받지 않아요"}
        </p>
        <div className={styles.liveButtons}>
          {view?.qOpen ? null : (
            <button type="button" className="btn btnSmall" disabled={busy} onClick={() => act({ action: "q_open" })}>
              질문 받기
            </button>
          )}
          {view?.qOpen || visible.length ? (
            <button
              type="button"
              className="btn btnSmall"
              disabled={busy}
              onClick={async () => {
                const ok = await act(
                  { action: "q_finish" },
                  visible.length
                    ? `질문을 마칠까요?\n\n직원 화면과 전광판에서 질문과 답변이 모두 내려가요. 받은 질문 ${visible.length}개는 보관함에 남아서 나는 계속 볼 수 있어요.`
                    : undefined,
                );
                if (ok) setArchiveVersion((n) => n + 1);
              }}
            >
              🧹 질문 마치기
            </button>
          ) : null}
        </div>
      </div>
      {view?.board.length ? (
        <p className={styles.meta}>
          전광판에 띄운 질문 <b>{view.board.length}개</b> (최대 {BOARD_MAX}개, 넘치면 먼저 띄운 것부터 내려가요)
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className={styles.meta}>아직 받은 질문이 없어요</p>
      ) : (
        <ul className={styles.questions}>
          {visible.map((q) => (
            <li key={q.id} className={onBoard.has(q.id) ? styles.qShown : undefined}>
              <p className={styles.qText}>{q.text}</p>
              <p className={styles.qWho}>
                {q.nickname ? `${q.nickname}님` : "별명 없음"} ·{" "}
                {new Date(q.created_at).toLocaleTimeString("ko-KR", {
                  timeZone: TZ,
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
              <AnswerBox q={q} busy={busy} onSave={(text) => act({ action: "q_answer", id: q.id, text })} />
              <div className={styles.liveButtons}>
                {onBoard.has(q.id) ? (
                  <button
                    type="button"
                    className="btn btnLight btnSmall"
                    disabled={busy}
                    onClick={() => act({ action: "q_unshow", id: q.id })}
                  >
                    📺 전광판에서 내리기
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btnSmall"
                    disabled={busy}
                    onClick={() => act({ action: "q_show", id: q.id })}
                  >
                    📺 전광판에 띄우기
                  </button>
                )}
                <button
                  type="button"
                  className="btn btnLight btnSmall"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await act(
                      { action: "q_hide", id: q.id },
                      "이 질문을 보관함으로 옮길까요? 직원 화면과 전광판에서는 사라지고, 나는 보관함에서 볼 수 있어요",
                    );
                    if (ok) setArchiveVersion((n) => n + 1);
                  }}
                >
                  📁 보관함으로
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <QuestionArchive version={archiveVersion} onLoggedOut={onLoggedOut} />
    </article>
  );
}

/** 질문 하나의 답변: 적고 [답변 달기]하면 모든 직원에게 공개된다 */
function AnswerBox({
  q,
  busy,
  onSave,
}: {
  q: LiveQuestion;
  busy: boolean;
  onSave: (text: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(q.answer ?? "");
  if (q.answer && !editing) {
    return (
      <div className={styles.answered}>
        <p className={styles.qText}>💬 {q.answer}</p>
        <p className={styles.qWho}>모든 직원에게 공개됨</p>
        <button
          type="button"
          className="btn btnLight btnSmall"
          onClick={() => {
            setText(q.answer ?? "");
            setEditing(true);
          }}
        >
          답변 고치기
        </button>
      </div>
    );
  }
  return (
    <div className={styles.answerBox}>
      <textarea
        className={styles.input}
        rows={2}
        value={text}
        maxLength={ANSWER_MAX}
        placeholder="답변을 적으면 질문과 함께 모든 직원에게 보여요"
        onChange={(e) => setText(e.target.value)}
      />
      <div className={styles.liveButtons}>
        <button
          type="button"
          className="btn btnSmall"
          disabled={busy || (!text.trim() && !q.answer)}
          onClick={async () => {
            const msg = text.trim() ? "이 답변을 모든 직원에게 공개할까요?" : "답변을 지우고 공개를 거둘까요?";
            if (!window.confirm(msg)) return;
            if (await onSave(text)) setEditing(false);
          }}
        >
          {text.trim() ? "답변 달기" : "답변 지우기"}
        </button>
        {editing ? (
          <button type="button" className="btn btnLight btnSmall" onClick={() => setEditing(false)}>
            그만두기
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CatHunt({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [game, setGame] = useState<CatGame | null>(null);
  const [place, setPlace] = useState("any");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/cat", { cache: "no-store" });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json()) as {
        game?: CatGame | null;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error);
      setGame(json.game ?? null);
    } catch (err) {
      setMsg(err instanceof Error && err.message ? err.message : "불러오지 못했어요");
    }
  }, [onLoggedOut]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(body: object, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/cat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json().catch(() => ({}))) as {
        game?: CatGame | null;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "server");
      setGame(json.game ?? null);
      setHint("");
    } catch (err) {
      setMsg(
        err instanceof Error && err.message !== "server" ? err.message : "하지 못했어요. 잠시 뒤 다시 눌러 주세요",
      );
    } finally {
      setBusy(false);
    }
  }

  const playing = game?.status === "playing";
  return (
    <article className={`bubble ${styles.card}`}>
      <h2 className={styles.cardTitle}>🐱 숨은 고양이 찾기</h2>
      {playing ? (
        <>
          <p className={styles.meta}>
            지금 놀이 중이에요 · 숨은 곳: <b>{catPlaceLabel(game.place)}</b>
            {game.hint ? ` · 힌트: ${game.hint}` : ""}
          </p>
          <button
            type="button"
            className="btn btnLight btnSmall"
            disabled={busy}
            onClick={() => act({ action: "stop" }, "고양이 찾기를 끝낼까요? 고양이가 사라져요")}
          >
            끝내기
          </button>
        </>
      ) : (
        <>
          {game?.status === "found" ? (
            <>
              <p className={styles.meta}>
                지난 판: <b>{game.winner}</b>님이 {catPlaceLabel(game.place)}에서 찾았어요 🎉 · 이 안내는 찾은 뒤{" "}
                {WINNER_SHOW_MS / 60_000}분 동안 모두의 화면 위에 보여요
              </p>
              <button
                type="button"
                className="btn btnLight btnSmall"
                disabled={busy}
                onClick={() => act({ action: "stop" }, "'고양이를 찾았어요' 안내를 모두의 화면에서 지금 내릴까요?")}
              >
                📢 안내 내리기
              </button>
            </>
          ) : null}
          <p className={styles.meta}>
            시작하면 마을·건물 안에 있는 모두의 화면 위에 알림 띠가 떠요. 처음 찾은 사람의 별명이 모두에게 보여요.
          </p>
          <div className={styles.noteRow}>
            <label className={styles.noteLabel} htmlFor="cat-place">
              숨길 곳
            </label>
            <select id="cat-place" className={styles.input} value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="any">아무 데나 (무작위)</option>
              {CAT_PLACES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <label className={styles.noteLabel} htmlFor="cat-hint">
              힌트 (선택)
            </label>
            <input
              id="cat-hint"
              className={styles.input}
              value={hint}
              maxLength={HINT_MAX}
              placeholder="연수원 어딘가에 있어요"
              onChange={(e) => setHint(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btnSmall"
            disabled={busy}
            onClick={() =>
              act(
                { action: "start", place, hint },
                `고양이를 ${place === "any" ? "아무 데나" : catPlaceLabel(place)}에 숨기고 시작할까요?`,
              )
            }
          >
            {busy ? "숨기는 중…" : "시작"}
          </button>
        </>
      )}
      {msg ? <p className={styles.meta}>{msg}</p> : null}
    </article>
  );
}

/** 내 폰으로 테스트 알림: 이 기기에서 알림을 허용하고 바로 한 번 보내 본다 (저장하지 않음) */
function TestPush({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setMsg(null);
    if (isIos() && !isStandalone()) {
      setMsg("아이폰은 사파리 공유 → 홈 화면에 추가 후, 그 아이콘으로 열어야 알림을 받을 수 있어요");
      return;
    }
    if (!pushSupported()) {
      setMsg("이 브라우저는 알림을 못 받아요. 크롬(안드로이드)이나 홈 화면 앱(아이폰)으로 열어 주세요");
      return;
    }
    setBusy(true);
    try {
      const sub = await requestPushSubscription();
      if (sub === "denied") {
        setMsg("알림이 꺼져 있어요. 휴대폰 설정에서 이 사이트 알림을 켜 주세요");
        return;
      }
      const res = await fetch("/api/admin/test-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub }),
      });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(res.ok ? "보냈어요. 몇 초 안에 알림이 떠요" : (json.error ?? "보내지 못했어요"));
    } catch (err) {
      console.error("[admin] test push", err);
      setMsg("알림을 켜지 못했어요. Vercel의 VAPID 공개 키와 Redeploy를 확인해 주세요");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`bubble ${styles.card}`}>
      <h2 className={styles.cardTitle}>내 폰으로 테스트 알림</h2>
      <p className={styles.meta}>이 화면을 휴대폰으로 열고 누르면, 이 휴대폰에 알림이 바로 와요. (저장하지 않아요)</p>
      <button type="button" className="btn btnSmall" onClick={send} disabled={busy}>
        {busy ? "보내는 중…" : "테스트 알림 보내기"}
      </button>
      {msg ? <p className={styles.meta}>{msg}</p> : null}
    </article>
  );
}

/** 칠판 한마디: 회의실·교육장·강당 칠판에 보일 한 줄 (비우고 저장하면 지운다) */
/** 관리자가 쓰는 짧은 글 (칠판 한마디·마을 입구 플래카드) */
/** 자유 게시판: 쪽지와 답글을 보고 지운다 (쓴 사람은 저장되지 않아 알 수 없다) */
function BoardAdmin({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [posts, setPosts] = useState<BoardPost[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/board", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { posts?: BoardPost[] }) => setPosts(j.posts ?? []))
      .catch(() => setMsg("불러오지 못했어요"));
  }, []);
  useEffect(load, [load]);

  async function remove(id: string, kind: "post" | "reply", text: string) {
    if (!window.confirm(`이 ${kind === "post" ? "쪽지(답글까지)" : "답글"}를 지울까요? 되돌릴 수 없어요.\n\n"${text}"`)) return;
    setBusy(id);
    setMsg("");
    try {
      const res = await fetch(`/api/admin/board?id=${id}&kind=${kind}`, { method: "DELETE" });
      if (res.status === 401) return onLoggedOut();
      if (!res.ok) throw new Error();
      setPosts((ps) =>
        kind === "post"
          ? (ps ?? []).filter((x) => x.id !== id)
          : (ps ?? []).map((x) => ({ ...x, replies: x.replies.filter((r) => r.id !== id) })),
      );
      setMsg("지웠어요");
    } catch {
      setMsg("지우지 못했어요. 잠시 뒤 다시 눌러 주세요");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className={`bubble ${styles.card}`}>
      <h2 className={styles.cardTitle}>📝 자유 게시판</h2>
      <button type="button" className="btn btnSmall" onClick={load}>
        새 쪽지 불러오기
      </button>
      <p className={styles.meta}>
        본사 앞 게시판에 붙은 쪽지예요. 이름 없이 올라와서 누가 썼는지는 알 수 없어요. {BOARD_KEEP_TEXT}가 지나면 저절로 지워져요.
      </p>
      {posts === null && !msg ? <p className={styles.meta}>불러오고 있어요…</p> : null}
      {posts?.length === 0 ? <p className={styles.meta}>아직 쪽지가 없어요.</p> : null}
      {posts?.map((p) => (
        <div key={p.id} className={styles.noteRow}>
          <div className={styles.noteInput}>
            <span style={{ flex: 1 }}>
              {p.body} <small>· ❤️ {p.hearts}</small>
            </span>
            <button type="button" className="btn btnSmall" disabled={busy === p.id} onClick={() => remove(p.id, "post", p.body)}>
              지우기
            </button>
          </div>
          {p.replies.map((r) => (
            <div key={r.id} className={styles.noteInput} style={{ paddingLeft: 16 }}>
              <span style={{ flex: 1 }}>↳ {r.body}</span>
              <button type="button" className="btn btnSmall" disabled={busy === r.id} onClick={() => remove(r.id, "reply", r.body)}>
                지우기
              </button>
            </div>
          ))}
        </div>
      ))}
      {msg ? <p className={styles.meta}>{msg}</p> : null}
    </article>
  );
}

function NotesCard({
  title,
  meta,
  rows,
  done,
  onLoggedOut,
}: {
  title: string;
  meta: string;
  rows: NoteRow[];
  done: [string, string];
  onLoggedOut: () => void;
}) {
  const [notes, setNotes] = useState<RoomNotes | null>(null);
  const [drafts, setDrafts] = useState<RoomNotes>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/notes", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { notes?: RoomNotes }) => {
        setNotes(j.notes ?? {});
        setDrafts(j.notes ?? {});
      })
      .catch(() => setNotes({}));
  }, []);

  async function save(space: string) {
    setBusy(space);
    setMsg((m) => ({ ...m, [space]: "" }));
    try {
      const res = await fetch("/api/admin/notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ space, message: drafts[space] ?? "" }),
      });
      if (res.status === 401) return onLoggedOut();
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok)
        throw new Error(
          json.error && json.error !== "server" ? json.error : "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요",
        );
      const text = (drafts[space] ?? "").replace(/s+/g, " ").trim();
      setNotes((n) => ({ ...n, [space]: text }));
      setMsg((m) => ({
        ...m,
        [space]: text ? done[0] : done[1],
      }));
    } catch (err) {
      setMsg((m) => ({
        ...m,
        [space]: err instanceof Error ? err.message : "저장하지 못했어요",
      }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className={`bubble ${styles.card}`}>
      <h2 className={styles.cardTitle}>{title}</h2>
      <p className={styles.meta}>{meta}</p>
      {notes === null ? <p className={styles.meta}>불러오고 있어요…</p> : null}
      {notes !== null
        ? rows.map((r) => (
            <form
              key={r.space}
              className={styles.noteRow}
              onSubmit={(e) => {
                e.preventDefault();
                save(r.space);
              }}
            >
              <label className={styles.noteLabel} htmlFor={`note-${r.space}`}>
                {r.label}
              </label>
              <div className={styles.noteInput}>
                <input
                  id={`note-${r.space}`}
                  className={styles.input}
                  maxLength={r.max}
                  placeholder={r.placeholder}
                  value={drafts[r.space] ?? ""}
                  onChange={(e) => setDrafts((d) => ({ ...d, [r.space]: e.target.value }))}
                />
                <button
                  type="submit"
                  className="btn btnSmall"
                  disabled={busy === r.space || (drafts[r.space] ?? "") === (notes[r.space] ?? "")}
                >
                  저장
                </button>
              </div>
              {msg[r.space] ? <p className={styles.meta}>{msg[r.space]}</p> : null}
            </form>
          ))
        : null}
    </article>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!password) return setError("비밀번호를 넣어 주세요");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        left?: number;
        minutes?: number;
      };
      if (res.ok) return onDone();
      if (res.status === 429) setError(`여러 번 틀려서 잠겼어요. ${json.minutes ?? 15}분 뒤에 다시 해 주세요`);
      else if (res.status === 401)
        setError(json.left ? `비밀번호가 달라요. ${json.left}번 더 틀리면 잠겨요` : "비밀번호가 달라요. 이제 잠겼어요");
      else setError("연결이 불안정해요. 잠시 뒤 다시 눌러 주세요");
    } catch {
      setError("연결이 불안정해요. 잠시 뒤 다시 눌러 주세요");
    } finally {
      setBusy(false);
      setPassword("");
    }
  }

  return (
    <form className={`bubble ${styles.login}`} onSubmit={submit} noValidate>
      <label htmlFor="admin-pw" className={styles.label}>
        관리자 비밀번호
      </label>
      <input
        id="admin-pw"
        className={styles.input}
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className={`btn ${styles.full}`} disabled={busy}>
        {busy ? "확인하고 있어요…" : "들어가기"}
      </button>
    </form>
  );
}

function CourseForm({
  course,
  onCancel,
  onSaved,
  onLoggedOut,
}: {
  course: AdminCourse | null;
  onCancel: () => void;
  onSaved: (saved: AdminCourse, wasNew: boolean) => void;
  onLoggedOut: () => void;
}) {
  const [v, setV] = useState<CourseInput>(course ? toInput(course) : EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CourseInput>(k: K, value: CourseInput[K]) => setV((cur) => ({ ...cur, [k]: value }));

  // 건물·층을 바꾸면 장소 이름이 자동 이름 그대로일 때만 따라 바꾼다
  function setPlace(building: "hq" | "training", floor: number) {
    setV((cur) => {
      const auto = cur.room === "" || cur.room === floorRoom(cur.building, cur.floor);
      return {
        ...cur,
        building,
        floor,
        room: auto ? floorRoom(building, floor) : cur.room,
      };
    });
  }

  const codeWillChange = course !== null && v.date !== kstDateKey(new Date(course.starts_at));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(course ? `/api/admin/courses/${course.id}` : "/api/admin/courses", {
        method: course ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const json = (await res.json().catch(() => ({}))) as {
        course?: AdminCourse;
        error?: string;
      };
      if (res.status === 401) return onLoggedOut();
      if (res.ok && json.course) return onSaved(json.course, course === null);
      setError(res.status === 400 && json.error ? json.error : "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요");
    } catch {
      setError("연결이 불안정해요. 잠시 뒤 다시 눌러 주세요");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={`bubble ${styles.form}`} onSubmit={submit} noValidate>
      <h2 className={styles.formTitle}>{course ? "교육 고치기" : "새 교육 추가"}</h2>

      <Field label="교육 이름" required>
        <input className={styles.input} value={v.title} maxLength={60} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="날짜" required>
        <input className={styles.input} type="date" value={v.date} onChange={(e) => set("date", e.target.value)} />
      </Field>
      <div className={styles.row2}>
        <Field label="시작" required>
          <input className={styles.input} type="time" value={v.start} onChange={(e) => set("start", e.target.value)} />
        </Field>
        <Field label="끝" required>
          <input className={styles.input} type="time" value={v.end} onChange={(e) => set("end", e.target.value)} />
        </Field>
      </div>
      <div className={styles.row2}>
        <Field label="건물" required>
          <select
            className={styles.input}
            value={v.building}
            onChange={(e) => {
              const b = e.target.value as "hq" | "training";
              setPlace(b, FLOORS[b][0].floor);
            }}
          >
            <option value="hq">본사</option>
            <option value="training">연수원</option>
          </select>
        </Field>
        <Field label="층" required>
          <select
            className={styles.input}
            value={v.floor}
            onChange={(e) => setPlace(v.building, Number(e.target.value))}
          >
            {FLOORS[v.building].map((f) => (
              <option key={f.floor} value={f.floor}>
                {f.floor}층 {f.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="장소 이름" required help="예: 3층 3·4회의실">
        <input className={styles.input} value={v.room} maxLength={40} onChange={(e) => set("room", e.target.value)} />
      </Field>
      <Field label="교육 주제">
        <input
          className={styles.input}
          value={v.topic}
          maxLength={100}
          onChange={(e) => set("topic", e.target.value)}
        />
      </Field>
      <Field label="사전 과제" help="제목에 '진단'이 들어가면 '진단 코드는 교육 코드와 같아요'가 보여요">
        <input
          className={styles.input}
          value={v.pretask_title}
          maxLength={100}
          onChange={(e) => set("pretask_title", e.target.value)}
        />
      </Field>
      <Field label="사전 과제 링크" help="비워 두면 '링크는 곧 알려 드릴게요'가 보여요">
        <input
          className={styles.input}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={v.pretask_url}
          onChange={(e) => set("pretask_url", e.target.value)}
        />
      </Field>
      <Field label="사전 과제 마감일" help="이날 오전 9시에 알림이 가요">
        <input
          className={styles.input}
          type="date"
          value={v.pretask_due}
          onChange={(e) => set("pretask_due", e.target.value)}
        />
      </Field>
      <Field label="식사" help="예: 점심 도시락, 저녁식사 · 장소 미정">
        <input className={styles.input} value={v.meal} maxLength={60} onChange={(e) => set("meal", e.target.value)} />
      </Field>

      {codeWillChange ? (
        <p className={styles.warn}>
          날짜를 바꾸면 교육 코드도 새 날짜로 바뀌어요. 이미 보낸 쪽지의 코드는 쓸 수 없게 돼요
        </p>
      ) : null}
      {!course ? <p className={styles.help}>교육 코드는 저장하면 날짜(월일 4자리)로 자동으로 만들어져요</p> : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.row2}>
        <button type="button" className="btn btnLight" onClick={onCancel} disabled={busy}>
          취소
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? "저장하고 있어요…" : "저장하기"}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  required,
  help,
  children,
}: {
  label: string;
  required?: boolean;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>
        {label}
        {required ? <span className={styles.req}> *</span> : null}
      </span>
      {children}
      {help ? <span className={styles.help}>{help}</span> : null}
    </label>
  );
}
