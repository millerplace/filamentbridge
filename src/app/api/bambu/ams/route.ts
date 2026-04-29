import { NextResponse } from "next/server";
import { pullAndIngestBambuAmsScans } from "@/lib/sync-orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readOptionalJson(request);
    const result = await pullAndIngestBambuAmsScans({
      connectTimeoutMs: body.connectTimeoutMs ? Number(body.connectTimeoutMs) : undefined,
      timeoutMs: body.timeoutMs ? Number(body.timeoutMs) : undefined,
      settleMs: body.settleMs ? Number(body.settleMs) : undefined,
      requestFullStatus: readOptionalBoolean(body.requestFullStatus),
      syncToPrinter: readOptionalBoolean(body.syncToPrinter) ?? false
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to pull Bambu AMS scans." },
      { status: 400 }
    );
  }
}

function readOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return undefined;
}

async function readOptionalJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value = await request.json();
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
