"use client";

import { useEffect, type ReactNode } from "react";
import styles from "./ActivitySheet.module.css";

type Props = { open: boolean; title: string; onClose: () => void; children: ReactNode };

/** 카페 카운터·책장을 누르면 아래에서 올라오는 창 */
export default function ActivitySheet({ open, title, onClose, children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.head}>
          <h2 id="activity-title" className={styles.title}>
            {title}
          </h2>
          <button type="button" className="btn btnLight btnSmall" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}

/** 창 안의 큰 활동 버튼 한 줄 */
export function ActivityButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className={`btn ${styles.action}`} onClick={onClick}>
      {children}
    </button>
  );
}
