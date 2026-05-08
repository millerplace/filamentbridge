import { NextResponse } from "next/server";
import { parseTagIngestRequest, readJsonBody, responseForError } from "@/lib/api-validation";
import { runTagSyncWorkflow } from "@/lib/sync-orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { sourceType, payload } = parseTagIngestRequest(await readJsonBody(request));
    const result = await runTagSyncWorkflow(payload, sourceType);
    return NextResponse.json(result);
  } catch (error) {
    const { body, status } = responseForError(error, "Failed to ingest tag.");
    return NextResponse.json(body, { status });
  }
}
