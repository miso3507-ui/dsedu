import type { PublicCourse } from "@/lib/courses";
import { needsParking, PARKING_URL, parkingDeadline } from "@/lib/parking";
import styles from "./ParkingNote.module.css";

/** 연수원 교육: 주차는 하루 전까지 신청해야 한다는 안내 + 신청 앱 버튼 (되묻지 않는다) */
export default function ParkingNote({ course }: { course: PublicCourse }) {
  if (!needsParking(course)) return null;
  return (
    <div className={styles.note}>
      <p className={styles.text}>
        🚗 <b>교육 하루 전({parkingDeadline(course)})까지</b> 주차 및 숙소를 신청해 주세요.
      </p>
      <a className={`btn btnLight ${styles.link}`} href={PARKING_URL} target="_blank" rel="noopener noreferrer">
        주차·숙소 신청하기 ↗
      </a>
    </div>
  );
}
