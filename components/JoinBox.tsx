"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PublicCourse } from "@/lib/courses";
import { formatMonthDay } from "@/lib/date";
import { NOTICE_LABELS, nextNotice } from "@/lib/notify-schedule";
import { isIos, isStandalone, pushSupported, requestPushSubscription } from "@/lib/push-client";
import { addJoinedCourse, setJoinedCode, setNotifyState } from "@/lib/storage";
import IosGuide from "./IosGuide";
import ParkingNote from "./ParkingNote";
import styles from "./JoinBox.module.css";

type Step =
  | { name: "idle" }
  | { name: "code"; error?: string }
  | { name: "checking" }
  | { name: "allow" } // 코드 맞음 → 알림 허용 버튼
  | { name: "subscribing" }
  | { name: "ios" } // 아이폰인데 홈 화면 앱이 아님 → 안내하고 멈춤
  | { name: "unsupported" }
  | { name: "done"; message: string; tone: "ok" | "warn" };

type Props = {
  course: PublicCourse;
  joined: boolean;
  onJoined: () => void;
};

/** 참여 완료 뒤 보여 줄 다음 알림 안내 */
export function joinedMessage(course: PublicCourse): string {
  const n = nextNotice(course, new Date());
  if (!n) return "참여 완료. 남은 알림은 없어요";
  return `참여 완료. ${formatMonthDay(n.sendAt)} 오전 9시에 ${NOTICE_LABELS[n.kind]}을 보내요`;
}

export default function JoinBox({ course, joined, onJoined }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [code, setCode] = useState("");

  const goToPlace = () =>
    router.push(`/village?from=home&go=${course.building}${course.floor ? `&floor=${course.floor}` : ""}`);

  async function onCheck(e: FormEvent) {
    e.preventDefault();
    if (!code) {
      setStep({ name: "code", error: "코드를 다시 확인해 주세요" });
      return;
    }
    setStep({ name: "checking" });
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, code }),
      });
      if (res.status === 400) {
        setStep({ name: "code", error: "코드를 다시 확인해 주세요" });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setStep({ name: "code", error: "연결이 불안정해요. 잠시 뒤 다시 눌러 주세요" });
      return;
    }

    // 코드가 맞으면 참여는 완료로 둔다.
    // 진단 코드 안내용으로 이 기기에만 저장한다 (사용자가 직접 넣은 값)
    setJoinedCode(course.id, code);
    addJoinedCourse(course.id);
    setNotifyState(course.id, "off");

    if (isIos() && !isStandalone()) {
      setStep({ name: "ios" });
      return;
    }
    if (!pushSupported()) {
      setStep({ name: "unsupported" });
      return;
    }
    setStep({ name: "allow" });
  }

  // 알림 허용 요청은 버튼을 누른 그 순간에 해야 휴대폰이 막지 않는다.
  async function onAllow() {
    setStep({ name: "subscribing" });
    try {
      const sub = await requestPushSubscription();
      if (sub === "denied") {
        setStep({ name: "done", tone: "warn", message: "알림이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요" });
        return;
      }
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, code, subscription: sub }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setNotifyState(course.id, "on");
      setStep({ name: "done", tone: "ok", message: joinedMessage(course) });
    } catch (err) {
      console.error("[join] subscribe", err);
      setStep({ name: "allow" });
      alert("알림을 켜지 못했어요. 잠시 뒤 다시 눌러 주세요");
    }
  }

  const finish = () => {
    onJoined();
  };

  // 이미 참여한 교육 (새로 열었을 때)
  if (joined && (step.name === "idle" || step.name === "code")) {
    return (
      <button type="button" className={`btn ${styles.full}`} onClick={goToPlace}>
        교육 장소로 이동하기
      </button>
    );
  }

  switch (step.name) {
    case "idle":
      return (
        <button type="button" className={`btn ${styles.full}`} onClick={() => setStep({ name: "code" })}>
          참여하고 알림 받기
        </button>
      );

    case "code":
    case "checking":
      return (
        <form className={styles.box} onSubmit={onCheck} noValidate>
          <label htmlFor={`code-${course.id}`} className={styles.label}>
            교육 코드
          </label>
          <div className={styles.row}>
            <input
              id={`code-${course.id}`}
              className={`${styles.input} ${step.name === "code" && step.error ? styles.inputError : ""}`}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="쪽지로 받은 숫자"
              value={code}
              autoFocus
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            <button type="submit" className="btn btnSmall" disabled={step.name === "checking"}>
              {step.name === "checking" ? "확인 중" : "확인"}
            </button>
          </div>
          {step.name === "code" && step.error ? (
            <p className={styles.error} role="alert">
              {step.error}
            </p>
          ) : null}
        </form>
      );

    case "allow":
    case "subscribing":
      return (
        <div className={styles.box}>
          <p className={styles.ok}>코드가 맞아요! 교육 전에 알림을 보내 드릴게요.</p>
          <button
            type="button"
            className={`btn ${styles.full}`}
            onClick={onAllow}
            disabled={step.name === "subscribing"}
          >
            {step.name === "subscribing" ? "알림을 켜는 중" : "알림 허용하기"}
          </button>
        </div>
      );

    case "ios":
      return (
        <div className={styles.box}>
          <IosGuide />
          <button type="button" className={`btn btnLight ${styles.full}`} onClick={finish}>
            확인했어요
          </button>
        </div>
      );

    case "unsupported":
      return (
        <div className={styles.box}>
          <p className={styles.warn}>
            참여는 완료됐어요. 다만 이 브라우저는 앱 알림을 받을 수 없어요. 크롬이나 사파리에서 열어 주세요.
          </p>
          <button type="button" className={`btn ${styles.full}`} onClick={finish}>
            확인했어요
          </button>
        </div>
      );

    case "done":
      return (
        <div className={styles.box}>
          <p className={step.tone === "ok" ? styles.ok : styles.warn} role="status">
            {step.message}
          </p>
          <ParkingNote course={course} />
          <button
            type="button"
            className={`btn ${styles.full}`}
            onClick={() => {
              finish();
              goToPlace();
            }}
          >
            교육 장소로 이동하기
          </button>
        </div>
      );
  }
}
