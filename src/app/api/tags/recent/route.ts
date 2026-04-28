import { NextResponse } from "next/server";
import { getDashboardSnapshot } from "@/lib/sync-orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getDashboardSnapshot());
}
