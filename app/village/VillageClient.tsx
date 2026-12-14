"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ChatBar from "@/components/ChatBar";
import { useCourses } from "@/components/useCourses";
import { todayEvents } from "@/lib/village-events";
import LiveBar from "@/components/LiveBar";
import { useLive } from "@/lib/useLive";
import { useCatGame } from "@/lib/useCatGame";
import { useMe } from "@/components/useNickname";
import { isBuildingId, type BuildingId } from "@/lib/buildings";
import { getBgm, getLastPlace, getOxPick, hasSeenIntro, markIntroSeen, setOxPick } from "@/lib/storage";
import { findBgm, playBgm, resumeAudio, stopBgm } from "@/lib/music";
import BgmBox from "@/components/BgmBox";
import { REACTIONS, useSpace } from "@/lib/presence";
import { spotOf } from "@/lib/village-map";
import type { VillageController } from "@/components/village/createGame";
import ActivitySheet from "@/components/ActivitySheet";
import { loadBook } from "@/lib/held-book";
import { BANNER_DEFAULT } from "@/lib/room-notes";
import { useRoomNotes } from "@/lib/useRoomNotes";
import LetterBox, { hasNewLetter } from "@/components/LetterBox";
import BoardSheet from "@/components/BoardSheet";
import GardenSheet from "@/components/GardenSheet";
import { PARKING_URL, PLACE_INFO, type SignPlace } from "@/lib/parking";
import styles from "./village.module.css";

/** 입력 칸 위에 보이는 최근 대화 줄 수 */
const CHAT_LINES = 2;
type ChatLine = { key: number; who: string; text: string; mine: boolean };

const GOING_TEXT: Record<BuildingId, string> = { home: "My홈으로", hq: "본사로", training: "연수원으로" };

// ② 마을
export default function VillageClient() {
  const router = useRouter();
  const me = useMe();
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<VillageController | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [sign, setSign] = useState<SignPlace | null>(null);
  const closeSign = useCallback(() => setSign(null), []);
  const [mailbox, setMailbox] = useState(false);
  const closeMailbox = useCallback(() => setMailbox(false), []);
  const [boardOpen, setBoardOpen] = useState(false);
  const closeBoard = useCallback(() => setBoardOpen(false), []);
  const [gardenOpen, setGardenOpen] = useState(false);
  const closeGarden = useCallback(() => setGardenOpen(false), []);
  const onGardenWaters = useCallback((w: number) => gameRef.current?.setGarden(w), []);
  // 마을 배경음악: 각자 🎵로 틀고 끈다. 고른 곡은 다음에 와도 이어서 튼다 (마을을 떠나면 멈춤)
  const [bgm, setBgm] = useState<string | null>(null);
  const [bgmOpen, setBgmOpen] = useState(false);
  const closeBgm = useCallback(() => setBgmOpen(false), []);
  useEffect(() => {
    const song = findBgm(getBgm());
    if (song) {
      playBgm(song);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBgm(song.id);
    }
    // 휴대폰이 소리를 막아 두었으면 화면을 처음 누를 때 소리가 나온다
    window.addEventListener("pointerdown", resumeAudio);
    return () => {
      window.removeEventListener("pointerdown", resumeAudio);
      stopBgm();
    };
  }, []);
  const refreshFlag = useCallback(() => gameRef.current?.setMailFlag(hasNewLetter()), []);
  const [intro, setIntro] = useState(false);
  const [going, setGoing] = useState<BuildingId | null>(null);
  // 말 기록: 입력 칸 위에 최근 두 줄. 저장하지 않고 이 화면에만 있다
  const [chatLog, setChatLog] = useState<ChatLine[]>([]);
  const chatKey = useRef(0);
  const addLine = useCallback((who: string, text: string, mine: boolean) => {
    chatKey.current += 1;
    const line = { key: chatKey.current, who, text, mine };
    setChatLog((l) => [...l, line].slice(-CHAT_LINES));
  }, []);
  const peerNames = useRef(new Map<string, string>());
  // 같은 마을 사람들 (Realtime). 받은 말풍선은 지도 위 그 사람 머리 위에 띄운다
  const onPeerSay = useCallback(
    (id: string, text: string) => {
      gameRef.current?.sayPeer(id, text);
      addLine(peerNames.current.get(id) ?? "누군가", text, false);
    },
    [addLine],
  );
  // 리액션: 보낸 사람 머리 위로 이모지가 떠오른다
  const onPeerReact = useCallback((emoji: string, id: string) => gameRef.current?.react(emoji, id), []);
  const { peers, update, say, react } = useSpace("village", me, onPeerSay, onPeerReact);
  const updateRef = useRef(update);
  const sayRef = useRef(say);
  useEffect(() => {
    updateRef.current = update;
    sayRef.current = say;
  }, [update, say]);
  useEffect(() => {
    peerNames.current = new Map(peers.map((p) => [p.id, p.nickname]));
  }, [peers]);

  useEffect(() => {
    gameRef.current?.setPeers(peers);
  }, [peers, status]);

  // 숨은 고양이 찾기: 마을에 숨었으면 지도에 그리고, 닿으면 찾기
  const cat = useCatGame();
  const catRef = useRef({ cat, nickname: me?.nickname ?? "" });
  useEffect(() => {
    catRef.current = { cat, nickname: me?.nickname ?? "" };
  }, [cat, me]);
  const hidden = cat.game?.status === "playing" && cat.game.place === "village" ? cat.game : null;
  useEffect(() => {
    if (status === "ready") gameRef.current?.setCat(hidden ? { x: hidden.x, y: hidden.y } : null);
  }, [hidden, status]);

  // 강의 도우미: OX 팻말 (공터)
  const live = useLive();
  const oxSign = live.view.ox
    ? { o: live.view.ox.o, x: live.view.ox.x, answer: live.view.ox.answer, open: live.view.ox.status === "open" }
    : null;
  const oxKey = JSON.stringify(oxSign);
  useEffect(() => {
    if (status === "ready") gameRef.current?.setOx(JSON.parse(oxKey));
  }, [oxKey, status]);
  // 공터 O·X 쪽에 멈춰 서면 그게 내 답 (같은 답이면 다시 안 보낸다)
  const liveRef = useRef({ live, nickname: me?.nickname ?? null });
  useEffect(() => {
    liveRef.current = { live, nickname: me?.nickname ?? null };
  }, [live, me]);

// 마을 입구 플래카드 (관리자가 /admin에서 바꾼다)
  const notes = useRoomNotes();
  const bannerTitle = notes["village-title"] || BANNER_DEFAULT;
  const bannerSub = notes["village-sub"] ?? "";
  useEffect(() => {
    if (status === "ready") gameRef.current?.setEntrance({ title: bannerTitle, sub: bannerSub });
  }, [bannerTitle, bannerSub, status]);

  // 오늘 교육이 있는 건물에 현수막
  const { courses } = useCourses();
  useEffect(() => {
    if (status === "ready") gameRef.current?.setEvents(todayEvents(courses));
  }, [courses, status]);

  useEffect(() => {
    if (!me || !hostRef.current) return;
    const host = hostRef.current;
    let destroyed = false;

    // ?from=hq: 그 건물 문 앞에서 시작. ?go=hq: 그 건물까지 걸어가서 들어간다.
    const params = new URLSearchParams(window.location.search);
    const from = params.get("from");
    const go = params.get("go");
    const floor = params.get("floor");
    const last = getLastPlace();
    const startId: BuildingId = isBuildingId(from) ? from : isBuildingId(last) ? last : "home";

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
          onState: (s) => updateRef.current({ x: s.x, y: s.y, pose: s.pose, held: null }),
          onShout: (text) => sayRef.current(text),
          onOxZone: (pick) => {
            const { live: l, nickname } = liveRef.current;
            const ox = l.view.ox;
            if (!ox || ox.status !== "open" || getOxPick(ox.round) === pick) return;
            setOxPick(ox.round, pick);
            l.vote(ox.round, pick, nickname);
          },
          onSign: (id) => setSign(id),
          onMailbox: () => setMailbox(true),
          onBoard: () => setBoardOpen(true),
          onGarden: () => setGardenOpen(true),
          onCat: async () => {
            const { cat: c, nickname } = catRef.current;
            if (!c.game || c.game.status !== "playing" || !nickname) return;
            const won = await c.claim(c.game.round, nickname);
            if (won) {
              gameRef.current?.greet("고양이를 찾았어요! 🎉");
              sayRef.current("고양이를 찾았어요! 🎉");
            } else gameRef.current?.greet("아쉬워요, 한발 늦었어요");
          },
          // [교육 장소로 이동하기]로 왔으면 그 교육 층으로 바로 들어간다.
          onEnter: (id, toFloor) =>
            router.push(
              toFloor
                ? `/place/${id}?floor=${toFloor}`
                : id === go && floor && /^\d{1,2}$/.test(floor)
                  ? `/place/${id}?floor=${floor}`
                  : `/place/${id}`,
            ),
        });
        gameRef.current.setHeldBook(loadBook()?.color ?? null);
        gameRef.current.setMailFlag(hasNewLetter());
        // 편지 도착 알림을 누르고 왔으면 우체통을 연다
        if (params.get("letter")) setMailbox(true);
        if (params.get("board")) setBoardOpen(true);
        if (params.get("garden")) setGardenOpen(true);
        // 모두의 화분: 지금 핀 꽃을 그린다
        fetch("/api/garden", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { waters?: number } | null) => {
            if (typeof j?.waters === "number") gameRef.current?.setGarden(j.waters);
          })
          .catch(() => {});
        setStatus("ready");
        if (from || go || params.get("letter")) window.history.replaceState(null, "", "/village");
        if (isBuildingId(go)) {
          setGoing(go);
          gameRef.current.walkToBuilding(go);
        }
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

  // 내 머리 위에 띄우고 같은 마을 사람들에게도 보낸다
  function talk(text: string) {
    gameRef.current?.greet(text);
    say(text);
    if (me) addLine(me.nickname, text, true);
  }

  return (
    <main className={styles.main}>
      <header className={styles.topbar}>
        <span className={styles.placeRow}>
          <span className={styles.place}>마을</span>
          <button
            type="button"
            className={`${styles.bgmBtn} ${bgm ? styles.bgmOn : ""}`}
            onClick={() => setBgmOpen(true)}
            aria-label={bgm ? `배경음악: ${findBgm(bgm)?.name ?? ""} 나오는 중` : "배경음악: 꺼짐"}
          >
            {bgm ? "🎵" : "🔇"}
          </button>
        </span>
        <span className={styles.count}>{peers.length > 0 ? `지금 ${peers.length + 1}명이 있어요` : "지금 나 혼자예요"}</span>
      </header>
      <LiveBar
        view={live.view}
        cat={cat.game}
        top={64}
        nickname={me.nickname}
        vote={live.vote}
        ask={live.ask}
        onPick={(p) => gameRef.current?.walkToOx(p)}
      />

      <div className={styles.stage} onPointerDown={() => setGoing(null)}>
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
        {going ? (
          <div className={`bubble ${styles.toast}`} role="status">
            {GOING_TEXT[going]} 걸어가고 있어요
          </div>
        ) : null}
        {intro && !going ? (
          <div className={`bubble ${styles.toast}`} role="status">
            먼저 My홈에서 내 교육을 확인하세요
          </div>
        ) : null}
      </div>

      <footer className={styles.bottombar}>
        {chatLog.length ? (
          <ul className={styles.chatLog} aria-label="최근 대화" aria-live="polite">
            {chatLog.map((l, i) => (
              <li key={l.key} className={i < chatLog.length - 1 ? styles.chatOld : styles.chatNew}>
                <b className={l.mine ? styles.chatMe : styles.chatWho}>{l.who}</b> {l.text}
              </li>
            ))}
          </ul>
        ) : null}
        <ChatBar onSend={talk} />
        <div className={styles.buttons}>
          <button type="button" className={`btn btnLight btnSmall ${styles.smallBtn}`} onClick={() => talk("안녕하세요!")}>
            인사하기
          </button>
          {REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              className={styles.reaction}
              aria-label={`${e} 보내기`}
              onClick={() => {
                if (react(e)) gameRef.current?.react(e);
              }}
            >
              {e}
            </button>
          ))}
          <button
            type="button"
            className={`btn btnSmall ${styles.smallBtn}`}
            onClick={() => gameRef.current?.walkToBuilding("home")}
          >
            My홈
          </button>
        </div>
      </footer>

      <ActivitySheet open={boardOpen} title="📝 대신동 자유 게시판" onClose={closeBoard}>
        <BoardSheet />
      </ActivitySheet>
      <ActivitySheet open={bgmOpen} title="🎵 마을 배경음악" onClose={closeBgm}>
        <BgmBox playing={bgm} onChange={setBgm} />
      </ActivitySheet>
      <ActivitySheet open={gardenOpen} title="🪴 모두의 화분" onClose={closeGarden}>
        <GardenSheet onWaters={onGardenWaters} />
      </ActivitySheet>
      <ActivitySheet open={mailbox} title="📮 대신동 우체통" onClose={closeMailbox}>
        <LetterBox onChange={refreshFlag} />
      </ActivitySheet>

      <ActivitySheet open={sign !== null} title={`🏫 ${sign ? PLACE_INFO[sign].title : ""}`} onClose={closeSign}>
        {sign ? (
          <div className={styles.directions}>
            <p className={styles.dirName}>📍 {PLACE_INFO[sign].name}</p>
            <a className="btn" href={PLACE_INFO[sign].mapUrl} target="_blank" rel="noopener noreferrer">
              지도에서 보기 ↗
            </a>
            {PLACE_INFO[sign].parking ? (
              <>
                <p className={styles.dirPark}>🚗 교육 하루 전까지 주차 및 숙소를 신청해 주세요.</p>
                <a className="btn" href={PARKING_URL} target="_blank" rel="noopener noreferrer">
                  주차·숙소 신청하기 ↗
                </a>
              </>
            ) : null}
          </div>
        ) : null}
      </ActivitySheet>
    </main>
  );
}
