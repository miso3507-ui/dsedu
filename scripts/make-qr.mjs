// 접속 QR 그림 만들기: npm run qr  (주소를 바꾸려면 npm run qr -- https://다른주소)
import QRCode from "qrcode";

const url = process.argv[2] ?? "https://dsedu.vercel.app/";
const file = "접속QR.png";
await QRCode.toFile(file, url, { width: 1024, margin: 2, color: { dark: "#4A3F35", light: "#FFFFFF" } });
console.log(`✓ ${file} 만들었어요 → ${url}`);
