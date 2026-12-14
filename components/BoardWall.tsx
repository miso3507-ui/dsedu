"use client";

import { useCallback, useEffect, useState } from "react";
import { agoText, BOARD_KEEP_TEXT, noteColors, type BoardPost } from "@/lib/board";
import styles from "./BoardWall.module.css";

const SHOW = 8;
const SHOW_BIG = 24;
const REFRESH_MS = 15000;

/** 전광판용 자유 게시판: 보기만 한다. 새 쪽지를 15초마다 불러온다 */
export default function BoardWall({ title, big = false }: { title: string; big?: boolean }) {
  const [posts, setPosts] = useState<BoardPost[] | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/board", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.posts)) setPosts(data.posts);
    } catch {
      // 다음에 다시 불러온다
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const shown = (posts ?? []).slice(0, big ? SHOW_BIG : SHOW);
  const colors = noteColors(shown.map((p) => p.id));

  return (
    <>
      <h2 className={title}>📝 자유 게시판</h2>
      <p className={styles.rule}>🙅 비방·욕설은 절대 안 돼요 · 쪽지는 {BOARD_KEEP_TEXT} 뒤에 사라져요</p>
      {posts === null ? null : shown.length === 0 ? (
        <p className={styles.empty}>본사 앞 게시판에 첫 쪽지를 붙여 보세요</p>
      ) : (
        <ul className={big ? `${styles.wall} ${styles.big}` : styles.wall}>
          {shown.map((p) => (
            <li key={p.id} className={styles.note} style={{ background: colors[p.id] }}>
              <span className={styles.body}>{p.body}</span>
              {p.replies.slice(big ? -3 : -2).map((r) => (
                <span key={r.id} className={styles.reply}>
                  ↳ {r.body}
                </span>
              ))}
              <span className={styles.meta}>
                {agoText(p.createdAt)}
                {p.replies.length > (big ? 3 : 2) ? ` · 답글 ${p.replies.length}` : ""} · ❤️ {p.hearts}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
