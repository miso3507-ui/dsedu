"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  agoText,
  BOARD_KEEP_TEXT,
  BOARD_MAX,
  noteColors,
  REPLY_MAX,
  type BoardPost,
} from "@/lib/board";
import { getBoardHearts, saveBoardHearts } from "@/lib/storage";
import styles from "./BoardSheet.module.css";

/** 대신동 자유 게시판: 주제별 쪽지 보기, 쪽지 붙이기, 공감 */
export default function BoardSheet() {
  const [posts, setPosts] = useState<BoardPost[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hearts, setHearts] = useState<string[]>(() => (typeof window === "undefined" ? [] : getBoardHearts()));
  /** 답글을 펼친 쪽지 */
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  async function sendReply(e: FormEvent, postId: string) {
    e.preventDefault();
    const body = reply.trim();
    if (!body) return setReplyError("답글을 적어 주세요");
    setReplyBusy(true);
    setReplyError(null);
    try {
      const res = await fetch("/api/board/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ postId, body }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.reply) {
        throw new Error(data?.error && data.error !== "server" ? data.error : "달지 못했어요. 잠시 뒤 다시 눌러 주세요");
      }
      setPosts((p) => p?.map((x) => (x.id === postId ? { ...x, replies: [...x.replies, data.reply] } : x)) ?? p);
      setReply("");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "달지 못했어요");
    } finally {
      setReplyBusy(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/board", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.posts)) throw new Error("load");
      setPosts(data.posts);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    // 처음 한 번 불러오고, 30초마다 새 쪽지를 받아 온다
    const first = setTimeout(load, 0);
    const t = setInterval(load, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return setError("하고 싶은 말을 적어 주세요");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/board", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: "free", body }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.post) {
        throw new Error(data?.error && data.error !== "server" ? data.error : "붙이지 못했어요. 잠시 뒤 다시 눌러 주세요");
      }
      setPosts((p) => [data.post, ...(p ?? [])]);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "붙이지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  async function toggleHeart(id: string) {
    const on = !hearts.includes(id);
    const next = on ? [...hearts, id] : hearts.filter((h) => h !== id);
    setHearts(next);
    saveBoardHearts(next);
    setPosts((p) => p?.map((x) => (x.id === id ? { ...x, hearts: Math.max(0, x.hearts + (on ? 1 : -1)) } : x)) ?? p);
    try {
      const res = await fetch("/api/board/heart", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, on }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && typeof data?.hearts === "number") {
        setPosts((p) => p?.map((x) => (x.id === id ? { ...x, hearts: data.hearts } : x)) ?? p);
      }
    } catch {
      // 숫자는 다음에 불러올 때 맞춰진다
    }
  }

  const shown = posts ?? [];
  const colors = noteColors(shown.map((p) => p.id));

  return (
    <div className={styles.col}>
      <div className={styles.list}>
        <section className={styles.rules} aria-label="게시판 약속">
          <p className={styles.rulesTitle}>📌 게시판 약속</p>
          <p className={styles.rulesLine}>🙅 비방·욕설은 절대 안 돼요</p>
          <p className={styles.rulesLine}>🤐 실명·연락처는 적지 말아 주세요</p>
          <p className={styles.rulesLine}>🌙 쪽지는 {BOARD_KEEP_TEXT} 뒤에 사라져요</p>
          <p className={styles.rulesSmall}>이름 없이 올라가지만, 약속을 어긴 쪽지는 관리자가 지워요.</p>
        </section>
        {posts === null && !loadError ? <p className={styles.center}>쪽지를 불러오고 있어요…</p> : null}
        {loadError && posts === null ? (
          <p className={styles.center}>
            게시판을 불러오지 못했어요.{" "}
            <button type="button" className={styles.link} onClick={() => void load()}>
              다시 불러오기
            </button>
          </p>
        ) : null}
        {posts !== null && shown.length === 0 ? (
          <p className={styles.center}>
            오늘 쪽지가 아직 없어요. 첫 쪽지를 붙여 보세요!
          </p>
        ) : null}
        {shown.map((p) => {
          const mine = hearts.includes(p.id);
          return (
            <article key={p.id} className={styles.note} style={{ background: colors[p.id] }}>
              <p className={styles.tag}>{agoText(p.createdAt)}</p>
              <p className={styles.body}>{p.body}</p>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={openId === p.id ? styles.heartOn : styles.heart}
                  aria-expanded={openId === p.id}
                  onClick={() => {
                    setOpenId(openId === p.id ? null : p.id);
                    setReply("");
                    setReplyError(null);
                  }}
                >
                  💬 {p.replies.length ? p.replies.length : "답글"}
                </button>
                <button
                  type="button"
                  className={mine ? styles.heartOn : styles.heart}
                  aria-pressed={mine}
                  aria-label={mine ? "공감 취소" : "공감하기"}
                  onClick={() => void toggleHeart(p.id)}
                >
                  {mine ? "❤️" : "🤍"} {p.hearts}
                </button>
              </div>
              {openId === p.id ? (
                <div className={styles.replies}>
                  {p.replies.map((r) => (
                    <p key={r.id} className={styles.reply}>
                      <span className={styles.replyArrow}>↳</span> {r.body}
                      <span className={styles.replyAgo}> · {agoText(r.createdAt)}</span>
                    </p>
                  ))}
                  <form className={styles.row} onSubmit={(e) => void sendReply(e, p.id)}>
                    <input
                      className={styles.input}
                      value={reply}
                      maxLength={REPLY_MAX}
                      placeholder="답글 달기"
                      aria-label="답글 내용"
                      onChange={(e) => {
                        setReply(e.target.value);
                        setReplyError(null);
                      }}
                    />
                    <button type="submit" className="btn btnSmall" disabled={replyBusy}>
                      달기
                    </button>
                  </form>
                  {replyError ? <p className={styles.error}>{replyError}</p> : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      <form className={styles.write} onSubmit={submit}>
        <div className={styles.row}>
          <input
            className={styles.input}
            value={text}
            maxLength={BOARD_MAX}
            placeholder="점메추, 책 추천, 건의 무엇이든 좋아요"
            aria-label="쪽지 내용"
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
          <button type="submit" className="btn" disabled={busy}>
            붙이기
          </button>
        </div>
        {error ? <p className={styles.error}>{error}</p> : null}
      </form>
    </div>
  );
}
