import type { BambuAmsParseResult, BambuAmsTrayScan } from "./types";

type RecordLike = Record<string, unknown>;

export function parseBambuAmsReport(input: unknown): BambuAmsParseResult {
  const raw = normalizeStringJson(input);
  const warnings: string[] = [];
  const root = getRecord(raw);
  if (!root) {
    return { ok: false, scans: [], warnings: ["Bambu AMS report was not an object."], raw: input };
  }

  const amsRoot = getRecord(readPath(root, ["print", "ams"])) ?? getRecord(root.ams);
  if (!amsRoot) {
    return { ok: false, scans: [], warnings: ["Bambu report did not include print.ams data."], raw };
  }

  const scans: BambuAmsTrayScan[] = [];
  const amsUnits = getCollection(amsRoot.ams);
  if (amsUnits.length) {
    for (let amsIndex = 0; amsIndex < amsUnits.length; amsIndex += 1) {
      const amsUnit = getRecord(amsUnits[amsIndex]);
      if (!amsUnit) continue;
      const amsId = readInteger(amsUnit.id) ?? readInteger(amsUnit.ams_id) ?? amsIndex;
      const trays = getCollection(amsUnit.tray ?? amsUnit.trays);
      for (let trayIndex = 0; trayIndex < trays.length; trayIndex += 1) {
        const tray = getRecord(trays[trayIndex]);
        if (!tray) continue;
        scans.push(parseTray("ams", amsId, trayIndex, tray));
      }
    }
  }

  const virtualTray = getRecord(amsRoot.vt_tray);
  if (virtualTray) {
    scans.push(parseTray("virtual_tray", 255, 254, virtualTray));
  }

  if (!scans.length) {
    warnings.push("Bambu AMS report did not include any tray records.");
  }

  return {
    ok: scans.length > 0,
    scans,
    warnings,
    raw
  };
}

export function bambuAmsScanToStructuredPayload(scan: BambuAmsTrayScan): Record<string, unknown> | null {
  if (!scan.occupied) return null;
  const identity = scan.trayUuid ?? scan.tagUid ?? `ams:${scan.amsId}:tray:${scan.trayId}`;
  if (!scan.filamentType && !scan.trayInfoIdx && !scan.color) return null;

  return {
    uid: identity,
    tagId: scan.tagUid,
    materialType: scan.filamentType,
    productName: scan.productName,
    color: scan.color,
    grams: scan.weightGrams,
    nozzleTemperatureMin: scan.nozzleTemperature?.min,
    nozzleTemperatureMax: scan.nozzleTemperature?.max,
    bedTemperatureMin: scan.bedTemperature?.min,
    bedTemperatureMax: scan.bedTemperature?.max,
    customFields: {
      source: "bambu_ams",
      sourceLabel: scan.source === "virtual_tray" ? "Bambu external spool tray" : "Bambu AMS RFID scan",
      amsId: scan.amsId,
      trayId: scan.trayId,
      trayUuid: scan.trayUuid,
      tagUid: scan.tagUid,
      trayInfoIdx: scan.trayInfoIdx,
      bambuID: scan.trayInfoIdx,
      remainingPercent: scan.remainingPercent,
      amsSlotTarget: {
        amsId: scan.amsId,
        trayId: scan.trayId,
        externalSpool: scan.source === "virtual_tray"
      },
      rawBambuTray: scan.raw
    }
  };
}

function parseTray(source: BambuAmsTrayScan["source"], amsId: number, trayIndex: number, tray: RecordLike): BambuAmsTrayScan {
  const trayId = readInteger(tray.id) ?? readInteger(tray.tray_id) ?? trayIndex;
  const trayUuid = readCleanString(tray.tray_uuid);
  const tagUid = readCleanString(tray.tag_uid);
  const trayInfoIdx = readCleanString(tray.tray_info_idx);
  const filamentType = readCleanString(tray.tray_type);
  const productName = readCleanString(tray.tray_sub_brands) ?? readCleanString(tray.tray_name) ?? readCleanString(tray.name);
  const color = normalizeBambuColor(readCleanString(tray.tray_color));
  const nozzleTemperature = normalizeRange(readNumber(tray.nozzle_temp_min), readNumber(tray.nozzle_temp_max));
  const bedTemperature = normalizeRange(readNumber(tray.bed_temp_min), readNumber(tray.bed_temp_max));
  const remainingPercent = readNumber(tray.remain ?? tray.remaining_percent);
  const weightGrams = readNumber(tray.tray_weight ?? tray.weight ?? tray.weight_g);
  const occupied = Boolean(
    trayUuid ||
      tagUid ||
      trayInfoIdx ||
      filamentType ||
      productName ||
      color ||
      nozzleTemperature ||
      bedTemperature ||
      remainingPercent ||
      weightGrams
  );

  return {
    source,
    amsId,
    trayId,
    occupied,
    trayUuid,
    tagUid,
    trayInfoIdx,
    filamentType,
    productName,
    color,
    nozzleTemperature,
    bedTemperature,
    remainingPercent,
    weightGrams,
    raw: tray
  };
}

function normalizeStringJson(input: unknown): unknown {
  if (typeof input !== "string") return input;
  const trimmed = input.trim();
  if (!trimmed) return input;
  try {
    return JSON.parse(trimmed);
  } catch {
    return input;
  }
}

function normalizeBambuColor(value?: string): string | undefined {
  if (!value) return undefined;
  const clean = value.replace(/^#/, "").toUpperCase();
  if (clean === "00000000") return undefined;
  if (/^[0-9A-F]{6}$/.test(clean)) return `#${clean}FF`;
  if (/^[0-9A-F]{8}$/.test(clean)) return `#${clean}`;
  return value;
}

function normalizeRange(min?: number, max?: number) {
  if (!min && !max) return undefined;
  return {
    min: min || undefined,
    max: max || undefined
  };
}

function readPath(input: RecordLike, path: string[]): unknown {
  let cursor: unknown = input;
  for (const segment of path) {
    if (!cursor || typeof cursor !== "object" || Array.isArray(cursor)) return undefined;
    cursor = (cursor as RecordLike)[segment];
  }
  return cursor;
}

function getRecord(value: unknown): RecordLike | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as RecordLike) : undefined;
}

function getCollection(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = getRecord(value);
  return record ? Object.values(record) : [];
}

function readCleanString(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const clean = String(value).trim();
  if (!clean || clean === "0" || clean.toLowerCase() === "null" || clean.toLowerCase() === "unknown") return undefined;
  if (/^0+$/.test(clean)) return undefined;
  return clean;
}

function readInteger(value: unknown): number | undefined {
  const number = readNumber(value);
  return number === undefined ? undefined : Math.trunc(number);
}

function readNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}
