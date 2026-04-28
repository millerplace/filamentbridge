import { BambuClient } from "./bambu-client";
import { recordAuditStep } from "./audit";
import { prisma, fromJson, toJson } from "./db";
import { logger } from "./logger";
import { resolveFilamentSettings } from "./mapping-engine";
import { parseTagPayload } from "./tag-parser";
import { TigerTagClient } from "./tigertag-client";
import type { FilamentSettings, MappingResult, MappingRuleInput, SourceType, WorkflowResult } from "./types";

export async function runTagSyncWorkflow(input: unknown, sourceType: SourceType = "api"): Promise<WorkflowResult> {
  const rawPayload = toJson(input);
  const tagRead = await prisma.tagRead.create({
    data: {
      sourceType,
      rawPayload,
      status: "ingested"
    }
  });
  await recordAuditStep({ mode: "ingest", status: "success", tagReadId: tagRead.id, requestPayload: input });

  const parsed = parseTagPayload(input);
  await recordAuditStep({
    mode: "parse",
    status: parsed.ok ? "success" : "failed",
    tagReadId: tagRead.id,
    responsePayload: parsed,
    error: parsed.error
  });

  let spoolId: string | undefined;
  if (parsed.ok) {
    const spool = await prisma.spool.upsert({
      where: { externalKey: parsed.uniqueKey },
      create: {
        externalKey: parsed.uniqueKey,
        uid: parsed.data.uid,
        tagId: parsed.data.tagId,
        productId: parsed.data.productId,
        materialId: parsed.data.materialId,
        materialType: parsed.data.materialType,
        brand: parsed.data.brand,
        productName: parsed.data.productName,
        color: parsed.data.color,
        sku: parsed.data.sku,
        ean: parsed.data.ean,
        parsedData: toJson(parsed.data)
      },
      update: {
        uid: parsed.data.uid,
        tagId: parsed.data.tagId,
        productId: parsed.data.productId,
        materialId: parsed.data.materialId,
        materialType: parsed.data.materialType,
        brand: parsed.data.brand,
        productName: parsed.data.productName,
        color: parsed.data.color,
        sku: parsed.data.sku,
        ean: parsed.data.ean,
        parsedData: toJson(parsed.data)
      }
    });
    spoolId = spool.id;
    await prisma.tagRead.update({
      where: { id: tagRead.id },
      data: { status: "parsed", parsedPayload: toJson(parsed), spoolId }
    });
  } else {
    await prisma.tagRead.update({
      where: { id: tagRead.id },
      data: { status: "parse_failed", parsedPayload: toJson(parsed), error: parsed.error }
    });
  }

  const enrichment = parsed.ok ? await new TigerTagClient().enrich(parsed) : { status: "skipped" as const, error: "Parse failed." };
  await recordAuditStep({
    mode: "enrich",
    status: enrichment.status,
    tagReadId: tagRead.id,
    spoolId,
    requestPayload: { productId: parsed.data.productId, materialId: parsed.data.materialId, uid: parsed.data.uid },
    responsePayload: enrichment,
    error: enrichment.error
  });

  const rules = await loadMappingRules();
  const mapping = resolveFilamentSettings(parsed, enrichment, rules);
  await recordAuditStep({
    mode: "map",
    status: mapping.ok ? "success" : "validation_failed",
    tagReadId: tagRead.id,
    spoolId,
    responsePayload: mapping,
    error: mapping.validationErrors.join("; ") || undefined
  });

  if (spoolId) {
    await prisma.spool.update({
      where: { id: spoolId },
      data: { latestMapping: toJson(mapping) }
    });
  }

  const printer = await getOrCreateDefaultPrinter();
  const bambu = new BambuClient({
    id: printer.id,
    name: printer.name,
    ipAddress: printer.ipAddress,
    serial: printer.serial,
    accessCode: printer.accessCode,
    port: printer.port,
    username: printer.username,
    dryRun: printer.dryRun,
    experimentalWrites: printer.experimentalWrites
  });
  const sync = await bambu.sync(mapping.settings, mapping.settings.amsSlotTarget);
  await recordAuditStep({
    mode: "sync",
    status: sync.status,
    printerId: printer.id,
    tagReadId: tagRead.id,
    spoolId,
    requestPayload: sync.preview,
    responsePayload: sync.response,
    error: sync.error
  });

  await prisma.tagRead.update({
    where: { id: tagRead.id },
    data: { status: sync.ok ? "complete" : "sync_failed" }
  });

  logger.info({ tagReadId: tagRead.id, spoolId, syncStatus: sync.status }, "Completed tag sync workflow");
  return {
    tagReadId: tagRead.id,
    spoolId,
    parsed,
    enrichment,
    mapping,
    sync
  };
}

export async function loadMappingRules(): Promise<MappingRuleInput[]> {
  const records = await prisma.mappingRule.findMany({
    where: { enabled: true },
    orderBy: [{ priority: "asc" }, { updatedAt: "desc" }]
  });
  return records.map((record) => ({
    id: record.id,
    scope: record.scope as MappingRuleInput["scope"],
    matcher: record.matcher,
    priority: record.priority,
    enabled: record.enabled,
    settings: fromJson<Partial<FilamentSettings>>(record.settingsJson, { notes: [], warnings: [], sourceTrace: [] }),
    notes: record.notes
  }));
}

export async function getOrCreateDefaultPrinter() {
  const existing = await prisma.printer.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) return existing;
  return prisma.printer.create({
    data: {
      name: "Bambu P1S",
      port: Number(process.env.BAMBU_MQTT_PORT ?? 8883),
      username: process.env.BAMBU_MQTT_USERNAME ?? "bblp",
      dryRun: process.env.BAMBU_DRY_RUN !== "false",
      experimentalWrites: process.env.BAMBU_EXPERIMENTAL_WRITES === "true"
    }
  });
}

export async function getDashboardSnapshot() {
  const [printer, tagReads, spools, syncEvents, mappingRules, settings] = await Promise.all([
    getOrCreateDefaultPrinter(),
    prisma.tagRead.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
      include: { spool: true }
    }),
    prisma.spool.findMany({
      take: 10,
      orderBy: { updatedAt: "desc" }
    }),
    prisma.syncEvent.findMany({
      take: 20,
      orderBy: { createdAt: "desc" }
    }),
    prisma.mappingRule.findMany({
      orderBy: [{ scope: "asc" }, { priority: "asc" }]
    }),
    prisma.appSetting.findMany()
  ]);

  const client = new BambuClient({
    id: printer.id,
    name: printer.name,
    ipAddress: printer.ipAddress,
    serial: printer.serial,
    accessCode: printer.accessCode,
    port: printer.port,
    username: printer.username,
    dryRun: printer.dryRun,
    experimentalWrites: printer.experimentalWrites
  });
  const latestMapping = spools[0]?.latestMapping ? fromJson<MappingResult | null>(spools[0].latestMapping, null) : null;
  const preview = latestMapping?.settings ? client.preview(latestMapping.settings) : undefined;

  return {
    printer: maskPrinter(printer),
    tagReads,
    spools,
    syncEvents,
    mappingRules,
    settings,
    latestMapping,
    preview
  };
}

function maskPrinter<T extends { accessCode: string | null }>(printer: T): T & { accessCodeConfigured: boolean; accessCode: null } {
  return {
    ...printer,
    accessCodeConfigured: Boolean(printer.accessCode),
    accessCode: null
  };
}
