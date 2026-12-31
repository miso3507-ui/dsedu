"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AddToHome from "@/components/AddToHome";
import Character from "@/components/Character";
import { getAvatar, getNickname, markEnteredNow, NICKNAME_MAX, randomAvatar, setAvatar, setNickname, type Avatar } from "@/lib/storage";
import styles from "./page.module.css";

// ① 입장: 앱을 열 때마다 별명부터 정한다. 전에 쓴 별명이 있으면 미리 채워 두고 바꿀 수 있다.
export default function EntryPage() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [avatar, setAvatarState] = useState<Avatar | null>(null);
  const [returning, setReturning] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    const saved = getNickname();
    // localStorage는 브라우저에서만 읽을 수 있어서 마운트 뒤에 상태로 옮긴다.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (saved) {
      setValue(saved);
      setReturning(true);
      setAvatarState(getAvatar());
    } else {
      // 처음 입장: 캐릭터 모습을 무작위로 정한다 (성별 구분 없음)
      setAvatarState(randomAvatar());
    }
    setChecked(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  /** 들어간 뒤 갈 곳. 알림 등으로 다른 화면에서 왔으면 그리로 돌려보낸다 */
  function nextPath() {
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/?") ? next : "/village";
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const nickname = value.trim();
    if (!nickname) {
      setError(true);
      return;
    }
    setNickname(nickname);
    if (avatar) setAvatar(avatar);
    markEnteredNow();
    router.replace(nextPath());
  }

  if (!checked || !avatar) return <main className={styles.main} />;

  return (
    <main className={styles.main}>
      <div className={styles.sun} aria-hidden="true" />
      <header className={styles.header}>
        <h1 className={styles.title}>대신동</h1>
        <p className={styles.lead}>
          {returning ? "이 별명으로 들어갈까요? 바꿔도 돼요" : "별명만 정하면 들어갈 수 있어요"}
        </p>
      </header>

      <div className={styles.hero} aria-hidden="true">
        <Character nickname={value.trim() || "나"} avatar={avatar} size={72} />
      </div>

      <form className={`bubble ${styles.form}`} onSubmit={onSubmit} noValidate>
        <label htmlFor="nickname" className={styles.label}>
          별명
        </label>
        <input
          id="nickname"
          className={`${styles.input} ${error ? styles.inputError : ""}`}
          value={value}
          maxLength={NICKNAME_MAX}
          autoComplete="off"
          placeholder={`1~${NICKNAME_MAX}자로 적어 주세요`}
          aria-invalid={error}
          aria-describedby="nickname-help"
          onChange={(e) => {
            setValue(e.target.value);
            if (error && e.target.value.trim()) setError(false);
          }}
        />
        {error ? (
          <p id="nickname-help" className={styles.error} role="alert">
            별명을 넣어 주세요
          </p>
        ) : (
          <p id="nickname-help" className={styles.help}>
            실명과 연락처는 묻지 않아요
          </p>
        )}
        <button type="submit" className={`btn ${styles.submit}`}>
          마을로 들어가기
        </button>
      </form>
      <AddToHome atEntry className={`btn btnLight btnSmall ${styles.addHome}`} onAdded={setAdded} />
      {added ? (
        <p className={styles.added} role="status">
          {added}
        </p>
      ) : null}
    </main>
  );
}
