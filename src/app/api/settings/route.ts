import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await prisma.appSetting.findMany({ orderBy: { key: "asc" } }));
}

export async function POST(request: Request) {
  const body = await request.json();
  const entries = Object.entries(body.settings ?? body);
  const results = [];
  for (const [key, value] of entries) {
    results.push(
      await prisma.appSetting.upsert({
        where: { key },
        create: { key, value: JSON.stringify(value) },
        update: { value: JSON.stringify(value) }
      })
    );
  }
  return NextResponse.json(results);
}
