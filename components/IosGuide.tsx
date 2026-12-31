import styles from "./IosGuide.module.css";

// 아이폰: "공유 → 홈 화면에 추가" 안내 그림 (직접 그린 SVG/CSS)
export default function IosGuide() {
  return (
    <div className={styles.wrap}>
      <p className={styles.lead}>
        참여는 완료됐어요. 아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림을 받을 수 있어요.
      </p>

      <ol className={styles.steps}>
        <li>
          <span className={styles.num}>1</span>
          <span>사파리 아래쪽</span>
          <span className={styles.chip} aria-label="공유 버튼">
            <ShareIcon />
          </span>
          <span>공유 버튼</span>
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
          <span>을 열고 다시 참여해 주세요</span>
        </li>
      </ol>
    </div>
  );
}

export function ShareIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2f7ae5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7.5 7.5 12 3l4.5 4.5" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

export function PlusSquareIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#4A3F35" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}
