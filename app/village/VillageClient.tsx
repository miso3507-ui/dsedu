"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ActivitySheet, { ActivityButton } from "@/components/ActivitySheet";
import { useMe } from "@/components/useNickname";
import { isBuildingId, type BuildingId } from "@/lib/buildings";
import { hasSeenIntro, markIntroSeen } from "@/lib/storage";
import { spotOf } from "@/lib/village-map";
import type { VillageController } from "@/components/village/createGame";
import styles from "./village.module.css";

// ② 마을
export default function VillageClient() {
  const router = useRouter();
  const me = useMe();
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<VillageController | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [intro, setIntro] = useState(false);
  const [activity, setActivity] = useState(false);
  const closeActivity = useCallback(() => setActivity(false), []);

  useEffect(() => {
    if (!me || !hostRef.current) return;
    const host = hostRef.current;
    let destroyed = false;

    // ?from=hq: 그 건물 문 앞에서 시작. ?go=hq: 그 건물까지 걸어가서 들어간다.
    const params = new URLSearchParams(window.location.search);
    const from = params.get("from");
    const go = params.get("go");
    const floor = params.get("floor");
    const startId: BuildingId = isBuildingId(from) ? from : "home";

    (async () => {
      try {
        await document.fonts.ready;
        const { createVillageGame } = await import("@/components/village/createGame");
        if (destroyed) return;
        const fontFamily = getComputedStyle(document.body).getPropertyValue("--font-title").trim() || "sans-serif";
        gameRef.current = createVillageGame(host, {
          nickname: me.nickname,
          avatar: me.avatar,
          fontFamily,
          start: spotOf(startId).door,
          // [교육 장소 가 보기]로 왔으면 그 교육 층으로 바로 들어간다.
          onEnter: (id) =>
            router.push(id === go && floor && /^\d{1,2}$/.test(floor) ? `/place/${id}?floor=${floor}` : `/place/${id}`),
        });
        setStatus("ready");
        if (from || go) window.history.replaceState(null, "", "/village");
        if (isBuildingId(go)) gameRef.current.walkToBuilding(go);
      } catch (err) {
        console.error("[village]", err);
        if (!destroyed) setStatus("error");
      }
    })();

    return () => {
      destroyed = true;
      gameRef.current?.destroy();
      gameRef.current = null;
    };
  }, [me, router]);

  // 처음 들어오면 안내를 3초 보여 준다.
  useEffect(() => {
    if (!me || hasSeenIntro()) return;
    markIntroSeen();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntro(true);
    const t = setTimeout(() => setIntro(false), 3000);
    return () => clearTimeout(t);
  }, [me]);

  if (!me) return <main className={styles.main} />;

  return (
    <main className={styles.main}>
      <header className={styles.topbar}>
        <span className={styles.place}>마을</span>
        <span className={styles.count}>지금 나 혼자예요</span>
      </header>

      <div className={styles.stage}>
        <div ref={hostRef} className={styles.canvas} />
        {status === "loading" ? <div className={styles.overlay}>마을을 불러오고 있어요…</div> : null}
        {status === "error" ? (
          <div className={styles.overlay}>
            <p>마을을 불러오지 못했어요</p>
            <button type="button" className="btn btnSmall" onClick={() => window.location.reload()}>
              다시 시도
            </button>
          </div>
        ) : null}
        {intro ? (
          <div className={`bubble ${styles.toast}`} role="status">
            먼저 My홈에서 내 교육을 확인하세요
          </div>
        ) : null}
      </div>

      <footer className={styles.bottombar}>
        <button type="button" className="btn btnLight" onClick={() => gameRef.current?.greet("안녕하세요!")}>
          인사하기
        </button>
        <button type="button" className="btn btnLight" onClick={() => setActivity(true)}>
          활동
        </button>
        <button type="button" className="btn" onClick={() => gameRef.current?.walkToBuilding("home")}>
          My홈
        </button>
      </footer>

      <ActivitySheet open={activity} onClose={closeActivity}>
        <ActivityButton
          onClick={() => {
            setActivity(false);
            gameRef.current?.sitNearestBench();
          }}
        >
          벤치에 앉기
        </ActivityButton>
        <ActivityButton
          onClick={() => {
            setActivity(false);
            gameRef.current?.swim();
          }}
        >
          연못에서 수영하기
        </ActivityButton>
      </ActivitySheet>
    </main>
  );
}
