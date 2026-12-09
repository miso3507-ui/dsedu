"use client";

import { useState, type FormEvent } from "react";
import type { PublicCourse } from "@/lib/courses";
import { BUILDING_NAMES } from "@/lib/buildings";
import { formatCourseWhen, formatDday, formatShortDate, fromKstDateKey } from "@/lib/date";
import styles from "./CourseCard.module.css";

type Props = {
  course: PublicCourse;
  expanded: boolean;
  onToggle?: () => void;
  showJoin?: boolean;
};

export default function CourseCard({ course, expanded, onToggle, showJoin = false }: Props) {
  const place = `${BUILDING_NAMES[course.building]} ${course.room}`;
  const dday = formatDday(course.starts_at);
  const summary = (
    <>
      <div className={styles.head}>
        <h3 className={styles.title}>{course.title}</h3>
        <span className={styles.dday}>{dday}</span>
      </div>
      <p className={styles.meta}>
        {formatShortDate(new Date(course.starts_at))} · {place}
      </p>
    </>
  );

  return (
    <article className={styles.card}>
      {onToggle ? (
        <button type="button" className={styles.summaryButton} onClick={onToggle} aria-expanded={expanded}>
          {summary}
          <span className={styles.chevron} aria-hidden="true">
            {expanded ? "▲" : "▼"}
          </span>
        </button>
      ) : (
        <div className={styles.summary}>{summary}</div>
      )}

      {expanded ? (
        <div className={styles.detail}>
          <Row label="일시">{formatCourseWhen(course.starts_at, course.ends_at)}</Row>
          <Row label="장소">{place}</Row>
          {course.topic ? <Row label="교육 주제">{course.topic}</Row> : null}
          {course.pretask_title ? (
            <Row label="사전 과제">
              <div>{course.pretask_title}</div>
              {course.pretask_due ? (
                <div className={styles.sub}>마감 {formatShortDate(fromKstDateKey(course.pretask_due))}</div>
              ) : null}
              {course.pretask_url ? (
                <a
                  className={`btn btnLight btnSmall ${styles.link}`}
                  href={course.pretask_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  진단하러 가기
                </a>
              ) : null}
            </Row>
          ) : null}
          {course.dinner ? <Row label="저녁식사">{course.dinner}</Row> : null}
          {showJoin ? <JoinBox /> : null}
        </div>
      ) : null}
    </article>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.label}>{label}</div>
      <div className={styles.value}>{children}</div>
    </div>
  );
}

// 코드 확인과 알림 허용은 (3)단계에서 붙인다. 지금은 입력창까지만 보여 준다.
function JoinBox() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("참여 기능은 곧 열려요. 조금만 기다려 주세요.");
  }

  if (!open) {
    return (
      <button type="button" className={`btn ${styles.join}`} onClick={() => setOpen(true)}>
        참여하고 알림 받기
      </button>
    );
  }

  return (
    <form className={styles.joinForm} onSubmit={onSubmit}>
      <label htmlFor="course-code" className={styles.label}>
        교육 코드
      </label>
      <div className={styles.joinRow}>
        <input
          id="course-code"
          className={styles.codeInput}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={8}
          placeholder="쪽지로 받은 숫자"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
        <button type="submit" className="btn btnSmall">
          확인
        </button>
      </div>
      {message ? <p className={styles.sub}>{message}</p> : null}
    </form>
  );
}
