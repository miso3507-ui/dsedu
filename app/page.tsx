import styles from "./page.module.css";

// (1)단계 자리 표시 화면. (2)단계에서 ① 입장 화면으로 바꾼다.
export default function Home() {
  return (
    <main className={styles.main}>
      <div className={styles.card}>
        <h1>대신동</h1>
        <p>마을을 짓고 있어요. 조금만 기다려 주세요.</p>
      </div>
    </main>
  );
}
