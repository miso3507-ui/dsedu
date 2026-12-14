"use client";

import { useCallback, useEffect, useState } from "react";
import { kstDateKey } from "@/lib/date";
import { addDaysKey, daysBetween, isLetterDate, LETTER_CHOICES, LETTER_MAX, LETTER_MAX_DAYS, letterDate } from "@/lib/letters";
import { openLetter, sealLetter } from "@/lib/letter-seal";
import { pushSupported, requestPushSubscription } from "@/lib/push-client";
import { getMyLetters, saveMyLetters, type MyLetter } from "@/lib/storage";
import styles from "./LetterBox.module.css";

/** 도착했는데 아직 안 열어 본 편지가 있는지 (우체통 깃발) */
export function hasNewLetter(list: MyLetter[] = getMyLetters()): boolean {
  const today = kstDateKey(new Date());
  return list.some((l) => l.deliverOn <= today && !l.opened);
}

type View = { kind: "list" } | { kind: "write" } | { kind: "sent"; letter: MyLetter } | { kind: "open"; id: string };

/** 마을 우체통: 미래의 나에게 편지 쓰기·받은 편지 열기 */
export default function LetterBox({ onChange }: { onChange: () => void }) {
  const [letters, setLetters] = useState<MyLetter[]>(() => getMyLetters());
  const [view, setView] = useState<View>(() =>
    getMyLetters().length === 0 ? { kind: "write" } : { kind: "list" },
  );
  const today = kstDateKey(new Date());

  const store = (list: MyLetter[]) => {
    setLetters(list);
    saveMyLetters(list);
    onChange();
  };

  if (view.kind === "write") {
    return (
      <WriteLetter
        onBack={letters.length ? () => setView({ kind: "list" }) : null}
        onSent={(l) => {
          store([...letters, l]);
          setView({ kind: "sent", letter: l });
        }}
      />
    );
  }

  if (view.kind === "sent") {
    return (
      <div className={styles.col}>
        <p className={styles.sentBig}>📮 편지를 부쳤어요!</p>
        <p className={styles.center}>
          <b>{letterDate(view.letter.deliverOn)}</b>에 도착해요.
          <br />그날 아침 9시에 알림을 보내 드려요.
        </p>
        <p className={styles.note}>
          알림을 허용하지 않았거나 이 기기의 앱 데이터를 지우면 알림이 오지 않을 수 있어요. 그날 이 우체통에서 열어 보세요.
        </p>
        <button type="button" className="btn" onClick={() => setView({ kind: "list" })}>
          우체통 보기
        </button>
      </div>
    );
  }

  if (view.kind === "open") {
    const l = letters.find((x) => x.id === view.id);
    if (!l) return null;
    return (
      <OpenLetter
        letter={l}
        onLoaded={(body) => store(letters.map((x) => (x.id === l.id ? { ...x, body, opened: true } : x)))}
        onBack={() => setView({ kind: "list" })}
      />
    );
  }

  const arrived = letters.filter((l) => l.deliverOn <= today).reverse();
  const waiting = letters.filter((l) => l.deliverOn > today).sort((a, b) => a.deliverOn.localeCompare(b.deliverOn));
  return (
    <div className={styles.col}>
      {arrived.map((l) => (
        <button key={l.id} type="button" className={styles.item} onClick={() => setView({ kind: "open", id: l.id })}>
          <span className={styles.env}>{l.opened ? "📄" : "💌"}</span>
          <span className={styles.itemText}>
            <span>
              <b>{letterDate(l.writtenOn)}</b>의 내가 보낸 편지
            </span>
            <small>{l.opened ? "다시 읽기" : "도착했어요! 눌러서 열어 보세요"}</small>
          </span>
        </button>
      ))}
      {waiting.map((l) => (
        <div key={l.id} className={`${styles.item} ${styles.waiting}`}>
          <span className={styles.env}>✉️</span>
          <span className={styles.itemText}>
            <span>
              <b>{letterDate(l.deliverOn)}</b>에 도착해요
            </span>
            <small>D-{daysBetween(today, l.deliverOn)} · 그날까지는 열 수 없어요</small>
          </span>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => setView({ kind: "write" })}>
        ✏️ 미래의 나에게 편지 쓰기
      </button>
    </div>
  );
}

function WriteLetter({ onBack, onSent }: { onBack: (() => void) | null; onSent: (l: MyLetter) => void }) {
  const [text, setText] = useState("");
  // 받을 날: 며칠 뒤(숫자) 또는 날짜 지정("date")
  const [days, setDays] = useState<number | "date">(LETTER_CHOICES[0].days);
  const today = kstDateKey(new Date());
  const [date, setDate] = useState("");
  const dateOk = days !== "date" || isLetterDate(date, today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!text.trim() || busy || !dateOk) return;
    setBusy(true);
    setError(null);
    // 도착 알림을 받을 주소 (허용하지 않으면 알림 없이 우체통에서만 열어 본다)
    let subscription: PushSubscriptionJSON | null = null;
    try {
      if (pushSupported()) {
        const r = await requestPushSubscription();
        if (r !== "denied") subscription = r;
      }
    } catch {
      subscription = null;
    }
    try {
      // 휴대폰에서 잠가서 보낸다. 열쇠는 이 기기에만 남긴다
      const { sealed, key } = await sealLetter(text.trim());
      const res = await fetch("/api/letters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          days === "date" ? { body: sealed, date, subscription } : { body: sealed, days, subscription },
        ),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) throw new Error("send");
      onSent({ id: data.id, writtenOn: data.writtenOn, deliverOn: data.deliverOn, key });
    } catch {
      setError("편지를 부치지 못했어요. 잠시 뒤 다시 해 주세요.");
      setBusy(false);
    }
  };

  return (
    <div className={styles.col}>
      <p className={styles.lead}>미래의 나에게 하고 싶은 말을 적어 보세요. 정한 날 아침에 도착해요.</p>
      <textarea
        className={styles.paper}
        value={text}
        maxLength={LETTER_MAX}
        rows={6}
        placeholder="예: 오늘 교육에서 다짐한 것, 1년 뒤의 나에게 하고 싶은 말"
        onChange={(e) => setText(e.target.value)}
      />
      <p className={styles.count}>
        {text.length}/{LETTER_MAX}
      </p>
      <p className={styles.label}>언제 받을까요?</p>
      <div className={styles.choices}>
        {LETTER_CHOICES.map((c) => (
          <button
            key={c.days}
            type="button"
            className={days === c.days ? styles.choiceOn : styles.choice}
            onClick={() => setDays(c.days)}
          >
            {c.label}
          </button>
        ))}
        <button
          type="button"
          className={days === "date" ? styles.choiceOn : styles.choice}
          onClick={() => setDays("date")}
        >
          날짜 지정
        </button>
      </div>
      {days === "date" ? (
        <label className={styles.dateRow}>
          📅 받을 날
          <input
            type="date"
            className={styles.dateInput}
            value={date}
            min={addDaysKey(today, 1)}
            max={addDaysKey(today, LETTER_MAX_DAYS)}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      ) : null}
      {days === "date" && date && !dateOk ? <p className={styles.error}>내일부터 2년 뒤까지 고를 수 있어요</p> : null}
      <p className={styles.note}>🔒 편지는 잠가서 보내요. 관리자도 볼 수 없고, 정한 날 이 기기에서만 열 수 있어요.</p>
      {error ? <p className={styles.error}>{error}</p> : null}
      <button type="button" className="btn" disabled={!text.trim() || busy || !dateOk || (days === "date" && !date)} onClick={send}>
        {busy ? "부치는 중이에요…" : "📮 우체통에 넣기"}
      </button>
      {onBack ? (
        <button type="button" className="btn btnLight" onClick={onBack}>
          받은 편지 보기
        </button>
      ) : null}
    </div>
  );
}

function OpenLetter({
  letter,
  onLoaded,
  onBack,
}: {
  letter: MyLetter;
  onLoaded: (body: string) => void;
  onBack: () => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "error" | "gone" | "locked">("idle");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await fetch(`/api/letters?id=${encodeURIComponent(letter.id)}`);
      if (res.status === 404) {
        setState("gone");
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.body !== "string") throw new Error("load");
      const plain = await openLetter(data.body, letter.key);
      if (plain === null) {
        setState("locked");
        return;
      }
      onLoaded(plain);
      setState("idle");
    } catch {
      setState("error");
    }
  }, [letter.id, letter.key, onLoaded]);

  // 처음 열 때 한 번 서버에서 받아 기기에 남긴다 (다음부터는 기기에서 바로 읽는다)
  const needs = letter.body === undefined;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (needs) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needs]);

  return (
    <div className={styles.col}>
      {letter.body !== undefined ? (
        <div className={styles.letter}>
          <p className={styles.letterHead}>{letterDate(letter.writtenOn)}의 나에게서</p>
          <p className={styles.letterBody}>{letter.body}</p>
        </div>
      ) : state === "gone" ? (
        <p className={styles.center}>편지를 찾지 못했어요. 도착하고 90일이 지나면 우체통에서 사라져요.</p>
      ) : state === "locked" ? (
        <p className={styles.center}>이 기기에는 편지를 여는 열쇠가 없어요. 편지를 쓴 기기에서 열어 주세요.</p>
      ) : state === "error" ? (
        <div className={styles.col}>
          <p className={styles.center}>편지를 불러오지 못했어요</p>
          <button type="button" className="btn btnSmall" onClick={load}>
            다시 시도
          </button>
        </div>
      ) : (
        <p className={styles.center}>봉투를 여는 중이에요…</p>
      )}
      <button type="button" className="btn btnLight" onClick={onBack}>
        우체통으로 돌아가기
      </button>
    </div>
  );
}
