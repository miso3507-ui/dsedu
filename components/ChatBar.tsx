"use client";

import { useState, type FormEvent } from "react";
import { CHAT_MAX } from "@/lib/presence";
import styles from "./ChatBar.module.css";

type Props = {
  /** 보낼 말. 내 말풍선 띄우기와 같은 공간 사람들에게 보내기는 부르는 쪽이 한다 */
  onSend: (text: string) => void;
};

/** 같은 공간 사람들에게 말풍선으로 보내는 한 줄 채팅. 저장하지 않는다 */
export default function ChatBar({ onSend }: Props) {
  const [text, setText] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = text.replace(/\s+/g, " ").trim();
    if (!t) return;
    onSend(t);
    setText("");
  }

  return (
    <form className={styles.chat} onSubmit={submit}>
      <input
        className={styles.input}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={CHAT_MAX}
        placeholder="말을 걸어 보세요 (예: 안녕, 열공해요!)"
        aria-label="채팅"
        enterKeyHint="send"
        autoComplete="off"
      />
      <button type="submit" className="btn btnSmall" disabled={!text.trim()}>
        보내기
      </button>
    </form>
  );
}
