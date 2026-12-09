import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BUILDING_IDS, BUILDING_NAMES, isBuildingId } from "@/lib/buildings";
import PlaceClient from "./PlaceClient";

export function generateStaticParams() {
  return BUILDING_IDS.map((building) => ({ building }));
}

export async function generateMetadata({ params }: PageProps<"/place/[building]">) {
  const { building } = await params;
  return { title: isBuildingId(building) ? `${BUILDING_NAMES[building]} · 대신동` : "대신동" };
}

// ③ 건물 안: My홈 · 본사 · 연수원이 같은 틀을 쓰고 내용만 다르다.
export default function PlacePage({ params }: PageProps<"/place/[building]">) {
  return (
    <Suspense fallback={<main style={{ minHeight: "100dvh", background: "var(--bubble)" }} />}>
      <Place params={params} />
    </Suspense>
  );
}

async function Place({ params }: { params: PageProps<"/place/[building]">["params"] }) {
  const { building } = await params;
  if (!isBuildingId(building)) notFound();
  return <PlaceClient building={building} />;
}
