"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Character from "@/components/Character";
import CourseCard from "@/components/CourseCard";
import JoinBox from "@/components/JoinBox";
import { useCourses } from "@/components/useCourses";
import { useRequiredNickname } from "@/components/useNickname";
import { BUILDING_NAMES, type BuildingId } from "@/lib/buildings";
import type { PublicCourse } from "@/lib/courses";
import { getJoinedCourseIds, getNotifyState, getPretaskDone, setPretaskDone } from "@/lib/storage";
import styles from "./place.module.css";

type Props = { building: BuildingId };

export default function PlaceClient({ building }: Props) {
  const nickname = useRequiredNickname();
  const courses = useCourses();
  const [bubble, setBubble] = useState<string | null>(null);

  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 3000);
    return () => clearTimeout(t);
  }, [bubble]);

  const here = useMemo(
    () => (building === "home" ? courses.courses : courses.courses.filter((c) => c.building === building)),
    [building, courses.courses],
  );

  if (!nickname) return <main className={styles.main} />;

  const title =
    building !== "home" && here.length === 1 ? `${BUILDING_NAMES[building]} · ${here[0].room}` : BUILDING_NAMES[building];

  return (
    <main className={styles.main}>
      <header className={styles.topbar}>
        <h1 className={styles.title}>{title}</h1>
        <Link href={`/village?from=${building}`} className="btn btnLight btnSmall">
          ← 마을
        </Link>
      </header>

      <section className={`${styles.room} ${styles[building]}`} aria-label={`${BUILDING_NAMES[building]} 방`}>
        <div className={styles.wall}>
          <div className={styles.window} />
          {building === "home" ? <div className={styles.shelf} /> : <div className={styles.board}>교육장</div>}
        </div>
        <div className={styles.floor}>
          <div className={styles.rug} />
          {building !== "home" ? <div className={styles.table} /> : <div className={styles.bed} />}
          <div className={styles.plant} />
        </div>
        <div className={styles.me}>
          <Character nickname={nickname} bubble={bubble} size={48} />
        </div>
      </section>

      <section className={styles.panel}>
        {building === "home" ? (
          <HomePanel state={courses.status} courses={here} retry={courses.retry} />
        ) : (
          <HallPanel state={courses.status} courses={here} retry={courses.retry} onGreet={() => setBubble("안녕하세요!")} />
        )}
      </section>
    </main>
  );
}

type PanelProps = {
  state: "loading" | "error" | "ready";
  courses: PublicCourse[];
  retry: () => void;
};

function Loading() {
  return <p className={styles.empty}>교육을 불러오고 있어요…</p>;
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className={styles.empty}>
      <p>교육을 불러오지 못했어요</p>
      <button type="button" className="btn btnSmall" onClick={retry}>
        다시 시도
      </button>
    </div>
  );
}

function HomePanel({ state, courses, retry }: PanelProps) {
  const [tab, setTab] = useState<"list" | "mine">("list");
  const [openId, setOpenId] = useState<string | null>(null);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);

  const reloadJoined = useCallback(() => setJoinedIds(getJoinedCourseIds()), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reloadJoined();
  }, [reloadJoined]);

  const mine = courses.filter((c) => joinedIds.includes(c.id));
  const toggle = (id: string) => setOpenId((cur) => (cur === id ? null : id));

  return (
    <>
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "list"}
          className={tab === "list" ? styles.tabOn : styles.tab}
          onClick={() => setTab("list")}
        >
          교육 목록
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          className={tab === "mine" ? styles.tabOn : styles.tab}
          onClick={() => {
            reloadJoined();
            setTab("mine");
          }}
        >
          내 교육
        </button>
      </div>

      <div className={styles.list}>
        {state === "loading" && courses.length === 0 ? <Loading /> : null}
        {state === "error" ? <LoadError retry={retry} /> : null}

        {state !== "error" && tab === "list" ? (
          <>
            {state === "ready" && courses.length === 0 ? <p className={styles.empty}>아직 열린 교육이 없어요</p> : null}
            {courses.map((c) => (
              <CourseCard
                key={c.id}
                course={c}
                expanded={openId === c.id}
                onToggle={() => toggle(c.id)}
                action={<JoinBox course={c} joined={joinedIds.includes(c.id)} onJoined={reloadJoined} />}
              />
            ))}
          </>
        ) : null}

        {state !== "error" && tab === "mine" ? (
          <>
            {state === "ready" && mine.length === 0 ? (
              <p className={styles.empty}>교육 목록에서 들을 교육을 골라 보세요</p>
            ) : null}
            {mine.map((c) => (
              <CourseCard
                key={c.id}
                course={c}
                expanded={openId === c.id}
                onToggle={() => toggle(c.id)}
                footer={<MyCourseStatus course={c} />}
              />
            ))}
          </>
        ) : null}
      </div>
    </>
  );
}

/** 내 교육: 알림 상태 + 사전 과제 완료 체크 */
function MyCourseStatus({ course }: { course: PublicCourse }) {
  const [notify, setNotify] = useState<"on" | "off">("off");
  const [done, setDone] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotify(getNotifyState(course.id));
    setDone(getPretaskDone(course.id));
  }, [course.id]);

  return (
    <>
      <span className={notify === "on" ? styles.notifyOn : styles.notifyOff}>
        알림 {notify === "on" ? "켜짐" : "꺼짐"}
      </span>
      {course.pretask_title ? (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={done}
            onChange={(e) => {
              setDone(e.target.checked);
              setPretaskDone(course.id, e.target.checked);
            }}
          />
          사전 과제 완료
        </label>
      ) : null}
    </>
  );
}

function HallPanel({ state, courses, retry, onGreet }: PanelProps & { onGreet: () => void }) {
  return (
    <>
      <div className={styles.list}>
        {state === "loading" && courses.length === 0 ? <Loading /> : null}
        {state === "error" ? <LoadError retry={retry} /> : null}
        {state === "ready" && courses.length === 0 ? (
          <p className={styles.empty}>이 건물에서 열리는 교육이 없어요</p>
        ) : null}
        {state !== "error" ? courses.map((c) => <CourseCard key={c.id} course={c} expanded />) : null}
      </div>
      <div className={styles.greet}>
        <button type="button" className="btn btnLight" onClick={onGreet}>
          인사하기
        </button>
      </div>
    </>
  );
}
