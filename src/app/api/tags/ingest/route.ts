import { NextResponse } from "next/server";
import { runTagSyncWorkflow } from "@/lib/sync-orchestrator";
import type { SourceType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const sourceType = (body.sourceType ?? "api") as SourceType;
    const payload = body.payload ?? body;
    const result = await runTagSyncWorkflow(payload, sourceType);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to ingest tag." },
      { status: 400 }
    );
  }
}
