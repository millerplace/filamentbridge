import { NextResponse } from "next/server";
import { BambuClient } from "@/lib/bambu-client";
import { prisma } from "@/lib/db";
import { getOrCreateDefaultPrinter } from "@/lib/sync-orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const printer = await getOrCreateDefaultPrinter();
  const status = await new BambuClient({
    id: printer.id,
    name: printer.name,
    ipAddress: printer.ipAddress,
    serial: printer.serial,
    accessCode: printer.accessCode,
    port: printer.port,
    username: printer.username,
    dryRun: printer.dryRun,
    experimentalWrites: printer.experimentalWrites
  }).status();

  return NextResponse.json({
    printer: {
      ...printer,
      accessCode: null,
      accessCodeConfigured: Boolean(printer.accessCode)
    },
    status
  });
}

export async function POST(request: Request) {
  const body = await request.json();
  const existing = await getOrCreateDefaultPrinter();
  const printer = await prisma.printer.update({
    where: { id: existing.id },
    data: {
      name: String(body.name ?? existing.name),
      ipAddress: body.ipAddress ? String(body.ipAddress) : null,
      serial: body.serial ? String(body.serial) : null,
      accessCode: body.accessCode === undefined ? existing.accessCode : body.accessCode ? String(body.accessCode) : null,
      port: Number(body.port ?? existing.port),
      username: String(body.username ?? existing.username),
      dryRun: Boolean(body.dryRun),
      experimentalWrites: Boolean(body.experimentalWrites)
    }
  });

  return NextResponse.json({
    ...printer,
    accessCode: null,
    accessCodeConfigured: Boolean(printer.accessCode)
  });
}
