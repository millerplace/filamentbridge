import { NextResponse } from "next/server";
import { parseSchema, printerUpdateSchema, readJsonBody, responseForError } from "@/lib/api-validation";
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
  try {
    const body = parseSchema(printerUpdateSchema, await readJsonBody(request));
    const existing = await getOrCreateDefaultPrinter();
    const printer = await prisma.printer.update({
      where: { id: existing.id },
      data: {
        name: body.name ?? existing.name,
        ipAddress: body.ipAddress === undefined ? existing.ipAddress : body.ipAddress,
        serial: body.serial === undefined ? existing.serial : body.serial,
        accessCode: body.accessCode === undefined ? existing.accessCode : body.accessCode,
        port: body.port ?? existing.port,
        username: body.username ?? existing.username,
        dryRun: body.dryRun ?? existing.dryRun,
        experimentalWrites: body.experimentalWrites ?? existing.experimentalWrites
      }
    });

    return NextResponse.json({
      ...printer,
      accessCode: null,
      accessCodeConfigured: Boolean(printer.accessCode)
    });
  } catch (error) {
    const { body, status } = responseForError(error, "Failed to save printer settings.");
    return NextResponse.json(body, { status });
  }
}
