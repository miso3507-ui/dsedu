"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { PublicCourse } from "@/lib/courses";
import { BUILDING_NAMES } from "@/lib/buildings";
import { compactTime, formatCourseWhen, formatDday, formatMonthDay, formatShortDate, fromKstDateKey, kstDateKey } from "@/lib/date";
import { getJoinedCode, STORAGE_EVENT } from "@/lib/storage";
import styles from "./CourseCard.module.css";

type Props = {
  course: PublicCourse;
  expanded: boolean;
  onToggle?: () => void;
  /** 상세 맨 아래 (참여 버튼 등) */
  action?: ReactNode;
  /** 접혀 있어도 늘 보이는 줄 (내 교육의 알림 상태 등) */
  footer?: ReactNode;
};

export default function CourseCard({ course, expanded, onToggle, action, footer }: Props) {
  const place = `${BUILDING_NAMES[course.building]} ${course.room}`;
  const dday = formatDday(course.starts_at);
  const joinedCode = useJoinedCode(course.id);
  const isDiagnosis = course.pretask_title?.includes("진단") ?? false;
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

      {course.notice ? (
        <p className={styles.notice} role="status">
          <span aria-hidden="true">📢 </span>
          {course.notice.message}
          <span className={styles.noticeAt}> · {noticeWhen(course.notice.at)}</span>
        </p>
      ) : null}

      {footer ? <div className={styles.footer}>{footer}</div> : null}

      {expanded ? (
        <div className={styles.detail}>
          <Row label="일시">
            <span className={styles.nowrap}>{formatCourseWhen(course.starts_at, course.ends_at)}</span>
          </Row>
          <Row label="장소">{place}</Row>
          {course.topic ? <Row label="교육 주제">{course.topic}</Row> : null}
          {course.pretask_title ? (
            <Row label="사전 과제">
              <div>{course.pretask_title}</div>
              {course.pretask_due ? (
                <div className={styles.sub}>마감 {formatShortDate(fromKstDateKey(course.pretask_due))}</div>
              ) : null}
              {/* 교육 코드를 진단 코드로 쓰는 과제(제목에 '진단')에만 코드 안내를 보인다 */}
              {isDiagnosis ? (
                <div className={styles.codeHint}>
                  {joinedCode ? (
                    <>
                      진단 코드 <b className={styles.code}>{joinedCode}</b>
                    </>
                  ) : (
                    "진단 코드는 교육 코드와 같아요"
                  )}
                </div>
              ) : null}
              {course.pretask_url ? (
                <a
                  className={`btn btnLight btnSmall ${styles.link}`}
                  href={course.pretask_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {isDiagnosis ? "진단하러 가기" : "과제하러 가기"}
                </a>
              ) : (
                <div className={styles.codeHint}>링크는 곧 알려 드릴게요</div>
              )}
            </Row>
          ) : null}
          {course.meal ? <Row label="식사">{course.meal}</Row> : null}
          <a className={`btn btnLight btnSmall ${styles.calendar}`} href={`/api/ics/${course.id}`} download={`${course.title}.ics`}>
            📅 내 캘린더에 추가
          </a>
          {action}
        </div>
      ) : null}
    </article>
  );
}

/** 공지 보낸 때: 오늘이면 시각만, 아니면 날짜와 시각 */
function noticeWhen(at: string): string {
  const d = new Date(at);
  const time = compactTime(d);
  return kstDateKey(d) === kstDateKey(new Date()) ? `오늘 ${time}` : `${formatMonthDay(d)} ${time}`;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.label}>{label}</div>
      <div className={styles.value}>{children}</div>
    </div>
  );
}

/** 참여할 때 이 기기에서 넣은 코드 (사전 과제 진단 코드와 같다) */
function useJoinedCode(courseId: string): string | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setCode(getJoinedCode(courseId));
    read();
    window.addEventListener(STORAGE_EVENT, read);
    return () => window.removeEventListener(STORAGE_EVENT, read);
  }, [courseId]);
  return code;
}