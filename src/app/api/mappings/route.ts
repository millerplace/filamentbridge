import { NextResponse } from "next/server";
import { prisma, toJson } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rules = await prisma.mappingRule.findMany({
    orderBy: [{ scope: "asc" }, { priority: "asc" }, { updatedAt: "desc" }]
  });
  return NextResponse.json(rules);
}

export async function POST(request: Request) {
  const body = await request.json();
  const settingsJson = typeof body.settingsJson === "string" ? body.settingsJson : toJson(body.settings ?? {});
  const data = {
    scope: String(body.scope ?? "brand"),
    matcher: String(body.matcher ?? "").trim(),
    priority: Number(body.priority ?? 100),
    enabled: Boolean(body.enabled ?? true),
    settingsJson,
    notes: body.notes ? String(body.notes) : null
  };

  if (!data.matcher) {
    return NextResponse.json({ ok: false, error: "Matcher is required." }, { status: 400 });
  }

  const rule = body.id
    ? await prisma.mappingRule.update({ where: { id: String(body.id) }, data })
    : await prisma.mappingRule.create({ data });
  return NextResponse.json(rule);
}
