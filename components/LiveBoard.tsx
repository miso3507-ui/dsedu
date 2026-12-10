"use client";

import { useEffect, useState } from "react";
import { timeLeft, timerVisible, type LiveView } from "@/lib/live";
import styles from "./LiveBoard.module.css";

/** 전광판 아래쪽 큰 판: 쉬는 시간 카운트다운 · OX 퀴즈 · 띄운 질문 */
export default function LiveBoard({ view }: { view: LiveView }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!view.timer) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view.timer]);

  const showTimer = now > 0 && timerVisible(view.timer, now);
  if (!showTimer && !view.ox && !view.shown && !view.qOpen) return null;
  const left = view.timer ? timeLeft(view.timer.endsAt, now) : null;
  const ox = view.ox;
  const total = ox ? ox.o + ox.x : 0;

  return (
    <div className={styles.dock}>
      {showTimer && view.timer ? (
        <section className={`${styles.card} ${left ? "" : styles.done}`}>
          <p className={styles.label}>⏰ {view.timer.label}</p>
          <p className={styles.big}>{left ?? "끝! 교육장으로 돌아와 주세요"}</p>
        </section>
      ) : null}

      {ox ? (
        <section className={`${styles.card} ${styles.wide}`} key={ox.round}>
          <p className={styles.label}>OX 퀴즈</p>
          <p className={styles.question}>{ox.question}</p>
          <div className={styles.bars}>
            {[true, false].map((pick) => {
              const n = pick ? ox.o : ox.x;
              const right = ox.answer === pick;
              const wrong = ox.answer !== null && !right;
              return (
                <div key={String(pick)} className={`${styles.side} ${pick ? styles.o : styles.x} ${right ? styles.right : ""} ${wrong ? styles.wrong : ""}`}>
                  <span className={styles.mark}>{pick ? "O" : "X"}</span>
                  <span className={styles.bar}>
                    <span style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                  </span>
                  <span className={styles.n}>{n}명</span>
                </div>
              );
            })}
          </div>
          {ox.answer !== null ? (
            <>
              <p className={styles.answer}>
                정답은 <b>{ox.answer ? "O" : "X"}</b>! 🎉 {ox.answer ? ox.o : ox.x}명이 맞혔어요
              </p>
              {ox.winners?.length ? (
                <p className={styles.winners}>
                  🏆 {ox.winners.join(", ")}
                  {(ox.answer ? ox.o : ox.x) > ox.winners.length ? ` 외 ${(ox.answer ? ox.o : ox.x) - ox.winners.length}명` : ""}
                </p>
              ) : null}
            </>
          ) : (
            <p className={styles.hint}>마을 공터 오른쪽은 O, 왼쪽은 X! 걸어가 서거나 휴대폰 위 [O] [X]를 눌러 주세요</p>
          )}
        </section>
      ) : null}

      {view.shown ? (
        <section className={`${styles.card} ${styles.wide}`} key={view.shown.id}>
          <p className={styles.label}>🙋 {view.shown.nickname ? `${view.shown.nickname}님의 질문` : "질문"}</p>
          <p className={styles.question}>{view.shown.text}</p>
          {view.shown.answer ? <p className={styles.answer}>💬 {view.shown.answer}</p> : null}
        </section>
      ) : view.qOpen ? (
        <section className={styles.card}>
          <p className={styles.label}>🙋 질문 받는 중</p>
          <p className={styles.hint}>휴대폰 화면 위 띠를 누르고 질문을 보내 주세요</p>
        </section>
      ) : null}
    </div>
  );
}
