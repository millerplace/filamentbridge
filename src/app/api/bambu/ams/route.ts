import { NextResponse } from "next/server";
import { bambuAmsRequestSchema, parseSchema, readOptionalJsonBody, responseForError } from "@/lib/api-validation";
import { pullAndIngestBambuAmsScans } from "@/lib/sync-orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = parseSchema(bambuAmsRequestSchema, await readOptionalJsonBody(request));
    const result = await pullAndIngestBambuAmsScans({
      connectTimeoutMs: body.connectTimeoutMs,
      timeoutMs: body.timeoutMs,
      settleMs: body.settleMs,
      requestFullStatus: body.requestFullStatus,
      syncToPrinter: body.syncToPrinter ?? false
    });
    return NextResponse.json(result);
  } catch (error) {
    const { body, status } = responseForError(error, "Failed to pull Bambu AMS scans.");
    return NextResponse.json(body, { status });
  }
}

