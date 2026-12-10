import type { PublicCourse } from "@/lib/courses";
import { needsParking, PARKING_URL, parkingDeadline } from "@/lib/parking";
import styles from "./ParkingNote.module.css";

/** 연수원 교육: 주차는 하루 전까지 신청해야 한다는 안내 + 신청 앱 버튼 (되묻지 않는다) */
export default function ParkingNote({ course }: { course: PublicCourse }) {
  if (!needsParking(course)) return null;
  return (
    <div className={styles.note}>
      <p className={styles.text}>
        🚗 차를 가져오시면 <b>교육 하루 전({parkingDeadline(course)})까지</b> 주차를 신청해 주세요. 숙소도 같은 곳에서
        신청해요.
      </p>
      <a className={`btn btnLight ${styles.link}`} href={PARKING_URL} target="_blank" rel="noopener noreferrer">
        주차·숙소 신청하기 ↗
      </a>
    </div>
  );
}
