import { ImageResponse } from "next/og";

// 앱 아이콘: 하늘, 잔디, 작은 집. 직접 그린 도형 (글자 없음).
export function renderAppIcon(size: number) {
  const u = size / 100;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#BFE6F5",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: 14 * u,
            top: 12 * u,
            width: 16 * u,
            height: 16 * u,
            borderRadius: 999,
            background: "#FFE48A",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 34 * u,
            background: "#9BD17A",
          }}
        />
        {/* 지붕 */}
        <div
          style={{
            position: "absolute",
            left: 22 * u,
            top: 22 * u,
            width: 0,
            height: 0,
            borderLeft: `${28 * u}px solid transparent`,
            borderRight: `${28 * u}px solid transparent`,
            borderBottom: `${24 * u}px solid #D9775B`,
          }}
        />
        {/* 벽 */}
        <div
          style={{
            position: "absolute",
            left: 28 * u,
            top: 46 * u,
            width: 44 * u,
            height: 32 * u,
            borderRadius: 6 * u,
            background: "#FFF9EC",
          }}
        />
        {/* 문 */}
        <div
          style={{
            position: "absolute",
            left: 44 * u,
            top: 60 * u,
            width: 12 * u,
            height: 18 * u,
            borderTopLeftRadius: 6 * u,
            borderTopRightRadius: 6 * u,
            background: "#9B6B47",
          }}
        />
        {/* 창문 */}
        <div
          style={{
            position: "absolute",
            left: 32 * u,
            top: 52 * u,
            width: 9 * u,
            height: 8 * u,
            borderRadius: 2 * u,
            background: "#BFE6F5",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 59 * u,
            top: 52 * u,
            width: 9 * u,
            height: 8 * u,
            borderRadius: 2 * u,
            background: "#BFE6F5",
          }}
        />
      </div>
    ),
    { width: size, height: size },
  );
}
