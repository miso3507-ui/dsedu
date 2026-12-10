"use client";

import { useEffect, useRef, useState } from "react";
import type { CatGame } from "@/lib/cat";
import { gameWinners, QUESTION_MAX, timeLeft, timerVisible, type LiveView, revealLeft } from "@/lib/live";
import { getOxPick, setOxPick, STORAGE_EVENT } from "@/lib/storage";
import styles from "./LiveBar.module.css";

type Props = {
  view: LiveView;
  /** 숨은 고양이 찾기 */
  cat: CatGame | null;
  top?: number;
  nickname: string | null;
  vote: (round: string, pick: boolean, nickname: string | null) => Promise<boolean>;
  ask: (text: string, nickname: string | null) => Promise<string | null>;
  /** OX를 골랐을 때 (마을: 공터로 걸어간다) */
  onPick?: (pick: boolean) => void;
};

type Kind = "timer" | "ox" | "q" | "cat";
/** 새 소식이 오면 이만큼 펼쳤다가 접는다 */
const PEEK_MS = 4000;

/**
 * 화면 위 작은 칩 한 줄: ⏰ 타이머 · OX 퀴즈 · 🙋 질문 · 🐱 고양이.
 * 새 소식이 오면 그 칩이 4초 동안 펼쳐지고, 누르면 다시 펼치거나 접는다. 마을을 덜 가린다.
 */
export default function LiveBar({ view, cat, top = 64, nickname, vote, ask, onPick }: Props) {
  const [now, setNow] = useState(0);
  const [pick, setPick] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<Kind | null>(null);
  const peekRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenRef = useRef<Record<Kind, string | null> | null>(null);
  const round = view.ox?.round ?? null;

  // 타이머는 1초마다 다시 그린다
  useEffect(() => {
    if (!view.timer) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view.timer]);

  // 새 문제면 내가 고른 답을 기기에서 다시 읽는다
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPick(round ? getOxPick(round) : null);
    // 마을에서 걸어가 고른 답도 바로 따라간다
    const sync = () => setPick(round ? getOxPick(round) : null);
    window.addEventListener(STORAGE_EVENT, sync);
    return () => window.removeEventListener(STORAGE_EVENT, sync);
  }, [round]);

  const showTimer = now > 0 && timerVisible(view.timer, now);
  const left = view.timer ? timeLeft(view.timer.endsAt, now) : null;

  // 소식마다 열쇠: 바뀌면 그 칩을 잠깐 펼친다 (처음 들어왔을 때 이미 있던 것도 한 번 보여 준다)
  const keys: Record<Kind, string | null> = {
    timer: showTimer && view.timer ? `${view.timer.endsAt}-${left ? "run" : "done"}` : null,
    // OX 문제·게임 상태가 바뀌면 (게임 결과 발표 포함)
    ox: view.ox || view.game ? `${view.ox?.round ?? ""}-${view.ox?.status ?? ""}-${view.game?.status ?? ""}` : null,
    // 질문 받기를 켰거나 새 답변이 달리면
    q: view.qOpen || view.qa.length ? `${view.qOpen}-${view.qa[0]?.id ?? 0}-${view.qa[0]?.answered_at ?? ""}` : null,
    cat: cat ? `${cat.round}-${cat.status}` : null,
  };
  const keyStr = JSON.stringify(keys);
  useEffect(() => {
    const k = JSON.parse(keyStr) as Record<Kind, string | null>;
    const before = seenRef.current;
    seenRef.current = k;
    const fresh = (["ox", "cat", "timer", "q"] as Kind[]).find((n) => k[n] && (!before || before[n] !== k[n]));
    if (fresh) {
      setOpen(fresh);
      if (peekRef.current) clearTimeout(peekRef.current);
      peekRef.current = setTimeout(() => setOpen((o) => (o === fresh ? null : o)), PEEK_MS);
    }
    // 사라진 소식이 펼쳐져 있으면 접는다
    setOpen((o) => (o && !k[o] ? null : o));
  }, [keyStr]);
  useEffect(
    () => () => {
      if (peekRef.current) clearTimeout(peekRef.current);
    },
    [],
  );

  if (!keys.timer && !keys.ox && !keys.q && !keys.cat) return null;

  function toggle(k: Kind) {
    if (peekRef.current) clearTimeout(peekRef.current);
    setOpen((o) => (o === k ? null : k));
  }

  async function choose(p: boolean) {
    if (!view.ox || view.ox.status !== "open") return;
    // 마을: 그쪽으로 걸어가서 멈추면 답이 된다
    if (onPick) {
      onPick(p);
      setOpen(null);
      return;
    }
    const r = view.ox.round;
    setPick(p);
    setOxPick(r, p);
    await vote(r, p, nickname);
  }

  const ox = view.ox;
  const game = view.game;
  const mine = game && nickname ? (game.ranking.find((r) => r.nickname === nickname) ?? null) : null;
  const chips: { k: Kind; label: string; alert?: boolean }[] = [];
  if (keys.timer && view.timer)
    chips.push({
      k: "timer",
      label: left ? `⏰ ${left}` : "⏰ 끝!",
      alert: !left,
    });
  if (game && (!ox || game.status === "done")) {
    chips.push({
      k: "ox",
      label: game.status === "done" ? "🏆 결과" : `🏁 ${mine?.score ?? 0}점`,
      alert: game.status === "done",
    });
  } else if (ox) {
    chips.push({
      k: "ox",
      label: game
        ? `🏁 ${ox.status === "revealed" ? `정답 ${ox.answer ? "O" : "X"}` : pick === null ? `${game.current}번 문제` : `내 답 ${pick ? "O" : "X"}`}`
        : ox.status === "revealed"
          ? `정답 ${ox.answer ? "O" : "X"}`
          : pick === null
            ? "OX 퀴즈"
            : `내 답 ${pick ? "O" : "X"}`,
      alert: ox.status === "open" && pick === null,
    });
    const secs = ox.status === "open" ? revealLeft(ox.revealAt, now) : null;
    if (secs !== null) chips[chips.length - 1].label += ` ⏱${secs}`;
  }
  if (keys.q)
    chips.push({
      k: "q",
      label: view.qa.length ? `💬 ${view.qa.length}` : "🙋 질문",
    });
  if (cat)
    chips.push({
      k: "cat",
      label: cat.status === "playing" ? "🐱 찾기" : "🐱 🎉",
    });

  return (
    <>
      <div className={styles.stack} style={{ top }}>
        <div className={styles.chips}>
          {chips.map((c) => (
            <button
              key={c.k}
              type="button"
              className={`${styles.chip} ${open === c.k ? styles.chipOn : ""} ${c.alert ? styles.chipAlert : ""}`}
              aria-expanded={open === c.k}
              onClick={() => toggle(c.k)}
            >
              {c.label}
            </button>
          ))}
        </div>

        {open === "timer" && view.timer ? (
          <div className={`bubble ${styles.panel} ${left ? "" : styles.done}`} role="timer">
            {left ? (
              <>
                ⏰ {view.timer.label} <b className={styles.clock}>{left}</b> 남았어요
              </>
            ) : (
              <>⏰ {view.timer.label} 끝! 교육장으로 돌아와 주세요</>
            )}
          </div>
        ) : null}

        {open === "ox" && game ? <GameLine game={game} mine={mine} /> : null}
        {open === "ox" && ox && !(game && game.status === "done") ? (
          <div className={`bubble ${styles.panel}`} key={ox.round}>
            <p className={styles.question}>
              <span className={styles.tag}>OX 퀴즈</span> {ox.question}
            </p>
            {ox.status === "open" && revealLeft(ox.revealAt, now) !== null ? (
              <p className={styles.small}>⏱ {revealLeft(ox.revealAt, now)}초 뒤에 정답을 공개해요</p>
            ) : null}
            {ox.status === "open" ? (
              <>
                {onPick ? <p className={styles.small}>공터 오른쪽은 O, 왼쪽은 X예요. 걸어가 서면 답이 돼요</p> : null}
                <div className={styles.oxButtons}>
                  <button
                    type="button"
                    className={`${styles.oxBtn} ${styles.o} ${pick === true ? styles.picked : ""}`}
                    aria-pressed={pick === true}
                    onClick={() => choose(true)}
                  >
                    O
                  </button>
                  <button
                    type="button"
                    className={`${styles.oxBtn} ${styles.x} ${pick === false ? styles.picked : ""}`}
                    aria-pressed={pick === false}
                    onClick={() => choose(false)}
                  >
                    X
                  </button>
                  <span className={styles.count}>
                    O {ox.o} · X {ox.x}
                  </span>
                </div>
              </>
            ) : (
              <>
                <p className={styles.result}>
                  정답은 <b>{ox.answer ? "O" : "X"}</b>!{" "}
                  {pick === null ? "" : pick === ox.answer ? "맞혔어요 🎉" : "아쉬워요 🥲"}{" "}
                  <span className={styles.count}>맞힌 사람 {ox.answer ? ox.o : ox.x}명</span>
                </p>
                {ox.winners?.length ? (
                  <Winners names={ox.winners} total={ox.answer ? ox.o : ox.x} me={nickname} />
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {open === "q" && keys.q ? (
          <div className={`bubble ${styles.panel}`}>
            {view.qOpen ? (
              <div className={styles.askRow}>
                <span>🙋 질문을 받고 있어요</span>
                <button type="button" className="btn btnSmall" onClick={() => setAsking(true)}>
                  질문 쓰기
                </button>
              </div>
            ) : null}
            {view.qa.length ? (
              <ul className={styles.qa}>
                {view.qa.map((q) => (
                  <li key={q.id}>
                    <p className={styles.qaQ}>
                      <b>Q.</b> {q.text} <span className={styles.count}>· {q.nickname ?? "직원"}님</span>
                    </p>
                    <p className={styles.qaA}>
                      <b>A.</b> {q.answer}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.small}>답변이 달리면 여기에서 모두 같이 볼 수 있어요</p>
            )}
          </div>
        ) : null}

        {open === "cat" && cat ? (
          <div className={`bubble ${styles.panel}`} key={`${cat.round}-${cat.status}`}>
            {cat.status === "playing"
              ? `🐱 고양이 찾기 중! ${cat.hint ? `힌트: ${cat.hint}` : "어딘가에 숨었어요"}`
              : cat.winner === nickname
                ? "🎉 내가 고양이를 찾았어요!"
                : `🎉 ${cat.winner}님이 고양이를 찾았어요!`}
          </div>
        ) : null}
      </div>

      {asking && view.qOpen ? <AskSheet nickname={nickname} ask={ask} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

/** OX 게임: 진행 중이면 내 점수·등수, 끝나면 결과 */
function GameLine({
  game,
  mine,
}: {
  game: NonNullable<LiveView["game"]>;
  mine: { score: number; rank: number } | null;
}) {
  if (game.status === "done") {
    const w = gameWinners(game);
    return (
      <div className={`bubble ${styles.panel} ${styles.done}`}>
        <p className={styles.question}>🏁 OX 게임 결과 ({game.revealed}문제)</p>
        <p className={styles.result}>
          {w.names.length
            ? `🏆 ${w.perfect ? "다 맞힌 사람" : `1등 (${w.score}문제)`}: ${w.names.join(", ")}`
            : "맞힌 사람이 없어요"}
        </p>
        {mine ? (
          <p className={styles.small}>
            🎉 나는 {mine.score}문제 맞혔어요 · {mine.rank}등
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className={`bubble ${styles.panel}`}>
      🏁 OX 게임 {game.current}/{game.total}번째 · 내 점수 <b>{mine?.score ?? 0}점</b>
      {mine && mine.score > 0 ? ` · 지금 ${mine.rank}등` : ""}
    </div>
  );
}

/** 맞힌 사람 별명들 (내 별명은 굵게) */
function Winners({ names, total, me }: { names: string[]; total: number; me: string | null }) {
  return (
    <p className={styles.winners}>
      🏆{" "}
      {names.map((n, i) => (
        <span key={`${n}-${i}`} className={n === me ? styles.meWin : undefined}>
          {n}
          {i < names.length - 1 ? ", " : ""}
        </span>
      ))}
      {total > names.length ? ` 외 ${total - names.length}명` : ""}
    </p>
  );
}

function AskSheet({ nickname, ask, onClose }: { nickname: string | null; ask: Props["ask"]; onClose: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    const err = await ask(text, nickname);
    setBusy(false);
    if (err) setMsg(err);
    else {
      setSent(true);
      setText("");
    }
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={`bubble ${styles.sheet}`}
        role="dialog"
        aria-label="질문하기"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className={styles.sheetTitle}>🙋 강사님께 질문하기</h2>
        {sent ? (
          <>
            <p className={styles.sheetText}>질문을 보냈어요! 담당자가 골라서 앞 화면에 띄워요.</p>
            <div className={styles.sheetButtons}>
              <button type="button" className="btn btnLight" onClick={() => setSent(false)}>
                하나 더
              </button>
              <button type="button" className="btn" onClick={onClose}>
                닫기
              </button>
            </div>
          </>
        ) : (
          <>
            <textarea
              className={styles.textarea}
              value={text}
              maxLength={QUESTION_MAX}
              rows={3}
              placeholder="궁금한 걸 적어 주세요"
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
            <p className={styles.counter}>
              {[...text].length}/{QUESTION_MAX}
            </p>
            <p className={styles.sheetText}>내 별명({nickname})이 함께 보여요</p>
            {msg ? <p className={styles.error}>{msg}</p> : null}
            <div className={styles.sheetButtons}>
              <button type="button" className="btn btnLight" onClick={onClose}>
                닫기
              </button>
              <button type="button" className="btn" disabled={busy || !text.trim()} onClick={send}>
                {busy ? "보내는 중…" : "보내기"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
