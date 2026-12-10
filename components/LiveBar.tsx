"use client";

import { useEffect, useState } from "react";
import { QUESTION_MAX, timeLeft, timerVisible, type LiveView } from "@/lib/live";
import { getOxPick, setOxPick, STORAGE_EVENT } from "@/lib/storage";
import styles from "./LiveBar.module.css";

type Props = {
  view: LiveView;
  top?: number;
  nickname: string | null;
  vote: (round: string, pick: boolean, nickname: string | null) => Promise<boolean>;
  ask: (text: string, nickname: string | null) => Promise<string | null>;
  /** OX를 골랐을 때 (마을: 공터로 걸어간다) */
  onPick?: (pick: boolean) => void;
};

/** 화면 위 강의 도우미 띠: 쉬는 시간 타이머 · OX 퀴즈 · 질문 받기 */
export default function LiveBar({ view, top = 64, nickname, vote, ask, onPick }: Props) {
  const [now, setNow] = useState(0);
  const [pick, setPick] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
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
  if (!showTimer && !view.ox && !view.qOpen) return null;

  async function choose(p: boolean) {
    if (!view.ox || view.ox.status !== "open") return;
    // 마을: 그쪽으로 걸어가서 멈추면 답이 된다
    if (onPick) {
      onPick(p);
      return;
    }
    const r = view.ox.round;
    setPick(p);
    setOxPick(r, p);
    await vote(r, p, nickname);
  }

  const left = view.timer ? timeLeft(view.timer.endsAt, now) : null;
  return (
    <>
      <div className={styles.stack} style={{ top }}>
        {showTimer && view.timer ? (
          <div className={`bubble ${styles.row} ${left ? "" : styles.done}`} role="timer">
            {left ? (
              <>
                ⏰ {view.timer.label} <b className={styles.clock}>{left}</b>
              </>
            ) : (
              <>⏰ {view.timer.label} 끝! 교육장으로 돌아와 주세요</>
            )}
          </div>
        ) : null}

        {view.ox ? (
          <div className={`bubble ${styles.row} ${styles.ox}`} key={view.ox.round}>
            <p className={styles.question}>
              <span className={styles.tag}>OX 퀴즈</span> {view.ox.question}
            </p>
            {view.ox.status === "open" ? (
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
                  O {view.ox.o} · X {view.ox.x}
                </span>
              </div>
            ) : (
              <p className={styles.result}>
                정답은 <b>{view.ox.answer ? "O" : "X"}</b>!{" "}
                {pick === null ? "" : pick === view.ox.answer ? "맞혔어요 🎉" : "아쉬워요 🥲"}{" "}
                <span className={styles.count}>맞힌 사람 {view.ox.answer ? view.ox.o : view.ox.x}명</span>
              </p>
            )}
          </div>
        ) : null}

        {view.qOpen ? (
          <button type="button" className={`bubble ${styles.row} ${styles.askBtn}`} onClick={() => setAsking(true)}>
            🙋 질문 받는 중 · 눌러서 질문하기
          </button>
        ) : null}
      </div>

      {asking && view.qOpen ? <AskSheet nickname={nickname} ask={ask} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

function AskSheet({
  nickname,
  ask,
  onClose,
}: {
  nickname: string | null;
  ask: Props["ask"];
  onClose: () => void;
}) {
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
      <div className={`bubble ${styles.sheet}`} role="dialog" aria-label="질문하기" onClick={(e) => e.stopPropagation()}>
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
