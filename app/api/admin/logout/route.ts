import { NextResponse, connection } from "next/server";
import { endSession } from "@/lib/admin";

export async function POST() {
  await connection();
  await endSession();
  return NextResponse.json({ ok: true });
}
