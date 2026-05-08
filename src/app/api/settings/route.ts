import { NextResponse } from "next/server";
import { parseSettingsRequest, readJsonBody, responseForError } from "@/lib/api-validation";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await prisma.appSetting.findMany({ orderBy: { key: "asc" } }));
}

export async function POST(request: Request) {
  try {
    const settings = parseSettingsRequest(await readJsonBody(request));
    const results = [];
    for (const [key, value] of Object.entries(settings)) {
      results.push(
        await prisma.appSetting.upsert({
          where: { key },
          create: { key, value: JSON.stringify(value) },
          update: { value: JSON.stringify(value) }
        })
      );
    }
    return NextResponse.json(results);
  } catch (error) {
    const { body, status } = responseForError(error, "Failed to save settings.");
    return NextResponse.json(body, { status });
  }
}
