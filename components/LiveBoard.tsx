"use client";

import { useEffect, useState } from "react";
import { gameWinners, timeLeft, timerVisible, type LiveView, revealLeft } from "@/lib/live";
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
  const game = view.game;
  if (!showTimer && !view.ox && !view.board.length && !view.qOpen && !game) return null;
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
          <p className={styles.label}>
            OX 퀴즈
            {ox.status === "open" && revealLeft(ox.revealAt, now) !== null ? (
              <b className={styles.secs}> ⏱ {revealLeft(ox.revealAt, now)}초</b>
            ) : null}
          </p>
          <p className={styles.question}>{ox.question}</p>
          <div className={styles.bars}>
            {[true, false].map((pick) => {
              const n = pick ? ox.o : ox.x;
              const right = ox.answer === pick;
              const wrong = ox.answer !== null && !right;
              return (
                <div
                  key={String(pick)}
                  className={`${styles.side} ${pick ? styles.o : styles.x} ${right ? styles.right : ""} ${wrong ? styles.wrong : ""}`}
                >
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
                  {(ox.answer ? ox.o : ox.x) > ox.winners.length
                    ? ` 외 ${(ox.answer ? ox.o : ox.x) - ox.winners.length}명`
                    : ""}
                </p>
              ) : null}
            </>
          ) : (
            <p className={styles.hint}>마을 공터 오른쪽은 O, 왼쪽은 X! 걸어가 서거나 휴대폰 위 [O] [X]를 눌러 주세요</p>
          )}
        </section>
      ) : null}

      {game ? <GameCard game={game} /> : null}

      {view.board.length ? (
        <section className={`${styles.card} ${styles.wide}`}>
          <p className={styles.label}>🙋 질문</p>
          <ul className={styles.qlist}>
            {view.board.map((q) => (
              <li key={q.id}>
                <p className={styles.q}>
                  {q.text} <span className={styles.who}>· {q.nickname ?? "직원"}님</span>
                </p>
                {q.answer ? <p className={styles.a}>💬 {q.answer}</p> : null}
              </li>
            ))}
          </ul>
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

/** OX 게임: 진행 중이면 순위 TOP 5, 끝나면 다 맞힌 사람·1등 */
function GameCard({ game }: { game: NonNullable<LiveView["game"]> }) {
  if (game.status === "done") {
    const w = gameWinners(game);
    return (
      <section className={`${styles.card} ${styles.wide} ${styles.result}`}>
        <p className={styles.label}>🏁 OX 게임 결과 · {game.revealed}문제</p>
        <p className={styles.question}>
          {w.names.length
            ? w.perfect
              ? `🏆 다 맞힌 사람: ${w.names.join(", ")}`
              : `🏆 1등 (${w.score}문제): ${w.names.join(", ")}`
            : "맞힌 사람이 없어요"}
        </p>
        {game.ranking.length > w.names.length ? (
          <p className={styles.hint}>
            {game.ranking
              .filter((r) => !w.names.includes(r.nickname))
              .slice(0, 6)
              .map((r) => `${r.rank}등 ${r.nickname}(${r.score})`)
              .join(" · ")}
          </p>
        ) : null}
      </section>
    );
  }
  return (
    <section className={styles.card}>
      <p className={styles.label}>
        🏁 OX 게임 · {game.current}/{game.total}번째
      </p>
      {game.ranking.length ? (
        <ol className={styles.rank}>
          {game.ranking.slice(0, 5).map((r, i) => (
            <li key={`${r.nickname}-${i}`}>
              <b>{r.rank}등</b> {r.nickname} <span className={styles.who}>{r.score}점</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.hint}>정답을 공개하면 순위가 나와요</p>
      )}
    </section>
  );
}
