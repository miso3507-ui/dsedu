"use client";

import { useCallback, useEffect, useState } from "react";
import { TZ } from "@/lib/date";
import type { LiveQuestion } from "@/lib/live";
import styles from "@/app/admin/admin.module.css";

const dayFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});
const timeFmt = new Intl.DateTimeFormat("ko-KR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/** 보관함: 직원 화면에서 내린 질문과 답변. 관리자만 보고, 받은 날짜별로 묶는다. version이 바뀌면 다시 읽는다 */
export default function QuestionArchive({ version, onLoggedOut }: { version: number; onLoggedOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ questions: LiveQuestion[]; total: number } | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/questions", { cache: "no-store" });
      if (res.status === 401) return onLoggedOut();
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as { questions: LiveQuestion[]; total: number });
      setError(false);
    } catch {
      setError(true);
    }
  }, [onLoggedOut]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [open, version, load]);

  const days: { day: string; items: LiveQuestion[] }[] = [];
  for (const q of data?.questions ?? []) {
    const day = dayFmt.format(new Date(q.created_at));
    const last = days[days.length - 1];
    if (last?.day === day) last.items.push(q);
    else days.push({ day, items: [q] });
  }

  return (
    <div className={styles.archive}>
      <button
        type="button"
        className="btn btnLight btnSmall"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "📁 보관한 질문 접기" : "📁 보관한 질문 보기"}
      </button>
      {!open ? null : error ? (
        <div className={styles.liveRow}>
          <p className={styles.meta}>보관한 질문을 불러오지 못했어요</p>
          <button type="button" className="btn btnLight btnSmall" onClick={load}>
            다시 시도
          </button>
        </div>
      ) : !data ? (
        <p className={styles.meta}>불러오고 있어요…</p>
      ) : data.questions.length === 0 ? (
        <p className={styles.meta}>아직 보관한 질문이 없어요</p>
      ) : (
        <>
          <p className={styles.meta}>
            모두 {data.total}개예요. 관리자에게만 보여요.
            {data.total > data.questions.length ? ` 최근 ${data.questions.length}개만 보여 드려요.` : ""}
          </p>
          <div className={styles.archiveList}>
            {days.map((d) => (
              <section key={d.day}>
                <h4 className={styles.archiveDay}>
                  {d.day} · {d.items.length}개
                </h4>
                <ul className={styles.archiveItems}>
                  {d.items.map((q) => (
                    <li key={q.id}>
                      <p className={styles.qText}>{q.text}</p>
                      {q.answer ? <p className={styles.archiveAnswer}>답변: {q.answer}</p> : null}
                      <p className={styles.qWho}>
                        {q.nickname ? `${q.nickname}님` : "별명 없음"} · {timeFmt.format(new Date(q.created_at))}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
