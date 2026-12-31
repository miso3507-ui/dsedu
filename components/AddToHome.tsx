"use client";

import { useEffect, useState } from "react";
import ActivitySheet from "@/components/ActivitySheet";
import { PlusSquareIcon, ShareIcon } from "@/components/IosGuide";
import { askInstall, installGuide, type InstallGuide } from "@/lib/install";
import { isStandalone } from "@/lib/push-client";
import styles from "./IosGuide.module.css";

type Props = {
  className?: string;
  onAdded: (message: string) => void;
  /** 입장 화면에서 쓸 때 (아직 별명을 정하기 전) */
  atEntry?: boolean;
};

/** 입장 화면·My홈: 다음에도 쉽게 들어오도록 홈 화면에 대신동을 추가한다. 이미 홈 화면 앱으로 열었으면 안 보인다 */
export default function AddToHome({ className, onAdded, atEntry = false }: Props) {
  const [show, setShow] = useState(false);
  const [guide, setGuide] = useState<InstallGuide | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(!isStandalone());
  }, []);

  async function onClick() {
    const result = await askInstall();
    if (result === "accepted") {
      setShow(false);
      onAdded("홈 화면에 추가했어요");
    } else if (result === "none") {
      setGuide(installGuide());
    }
  }

  if (!show) return null;
  return (
    <>
      <button type="button" className={className} onClick={onClick}>
        ⭐ 홈 화면에 대신동 추가하기
      </button>
      <ActivitySheet open={guide !== null} title="⭐ 홈 화면에 추가하기" onClose={() => setGuide(null)}>
        {guide ? <Guide kind={guide} atEntry={atEntry} /> : null}
      </ActivitySheet>
    </>
  );
}

function Guide({ kind, atEntry }: { kind: InstallGuide; atEntry: boolean }) {
  if (kind === "pc") {
    return (
      <div className={styles.wrap}>
        <p className={styles.lead}>
          컴퓨터에서는 키보드의 <b>Ctrl + D</b>를 누르면 즐겨찾기에 추가돼요. 맥에서는 <b>⌘ + D</b>예요.
        </p>
        <p className={styles.lead}>휴대폰에서 이 버튼을 누르면 홈 화면에 대신동 그림을 만들 수 있어요.</p>
      </div>
    );
  }
  if (kind === "kakao") {
    return (
      <div className={styles.wrap}>
        <p className={styles.lead}>카카오톡 안에서는 추가할 수 없어요. 먼저 다른 브라우저로 열어 주세요.</p>
        <ol className={styles.steps}>
          <li>
            <span className={styles.num}>1</span>
            <span>카카오톡 화면의 메뉴나 공유 버튼</span>
          </li>
          <li>
            <span className={styles.num}>2</span>
            <span className={styles.menu}>다른 브라우저로 열기</span>
          </li>
          <li>
            <span className={styles.num}>3</span>
            <span>{atEntry ? "첫 화면에서" : "My홈에서"} 이 버튼을 다시 눌러 주세요</span>
          </li>
        </ol>
      </div>
    );
  }
  const ios = kind === "ios";
  return (
    <div className={styles.wrap}>
      <p className={styles.lead}>휴대폰 홈 화면에 대신동 그림이 생겨서, 다음부터 한 번에 들어올 수 있어요.</p>
      <ol className={styles.steps}>
        <li>
          <span className={styles.num}>1</span>
          {ios ? (
            <>
              <span>브라우저의</span>
              <span className={styles.chip}>
                <ShareIcon />
              </span>
              <span>공유 버튼</span>
            </>
          ) : (
            <span>브라우저의 메뉴 버튼 (⋮ 또는 ≡)</span>
          )}
        </li>
        <li>
          <span className={styles.num}>2</span>
          <span className={styles.menu}>
            <span>홈 화면에 추가</span>
            <PlusSquareIcon />
          </span>
        </li>
        <li>
          <span className={styles.num}>3</span>
          <span>홈 화면의</span>
          <span className={styles.appIcon} aria-hidden="true" />
          <b>대신동</b>
          <span>을 눌러 들어와요</span>
        </li>
      </ol>
      {ios ? (
        <p className={styles.lead}>
          {atEntry
            ? "아이폰은 먼저 추가하고, 홈 화면의 대신동을 열어서 별명을 정하면 편해요."
            : "아이폰은 홈 화면에서 처음 열 때 별명을 다시 정하고, 교육 참여도 다시 해야 해요."}
        </p>
      ) : null}
    </div>
  );
}
