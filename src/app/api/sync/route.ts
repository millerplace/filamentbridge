import { NextResponse } from "next/server";
import { BambuClient } from "@/lib/bambu-client";
import { fromJson } from "@/lib/db";
import { getOrCreateDefaultPrinter } from "@/lib/sync-orchestrator";
import type { MappingResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json();
  const mapping = typeof body.mapping === "string" ? fromJson<MappingResult>(body.mapping, body.mapping) : body.mapping;
  if (!mapping?.settings) {
    return NextResponse.json({ ok: false, error: "Mapping settings are required." }, { status: 400 });
  }
  const printer = await getOrCreateDefaultPrinter();
  const result = await new BambuClient({
    id: printer.id,
    name: printer.name,
    ipAddress: printer.ipAddress,
    serial: printer.serial,
    accessCode: printer.accessCode,
    port: printer.port,
    username: printer.username,
    dryRun: printer.dryRun,
    experimentalWrites: printer.experimentalWrites
  }).sync(mapping.settings, mapping.settings.amsSlotTarget);

  return NextResponse.json(result);
}
