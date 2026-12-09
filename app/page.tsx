"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Character from "@/components/Character";
import { getNickname, NICKNAME_MAX, randomAvatar, setAvatar, setNickname, type Avatar } from "@/lib/storage";
import styles from "./page.module.css";

// ① 입장: 별명을 정한다. 별명이 이미 있으면 ② 마을로 바로 간다.
export default function EntryPage() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [avatar, setAvatarState] = useState<Avatar | null>(null);

  useEffect(() => {
    if (getNickname()) {
      router.replace("/village");
      return;
    }
    // 처음 입장: 캐릭터 모습을 무작위로 정한다 (성별 구분 없음)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvatarState(randomAvatar());
    setChecked(true);
  }, [router]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const nickname = value.trim();
    if (!nickname) {
      setError(true);
      return;
    }
    setNickname(nickname);
    if (avatar) setAvatar(avatar);
    router.push("/village");
  }

  if (!checked || !avatar) return <main className={styles.main} />;

  return (
    <main className={styles.main}>
      <div className={styles.sun} aria-hidden="true" />
      <header className={styles.header}>
        <h1 className={styles.title}>대신동</h1>
        <p className={styles.lead}>별명만 정하면 들어갈 수 있어요</p>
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
    </main>
  );
}
