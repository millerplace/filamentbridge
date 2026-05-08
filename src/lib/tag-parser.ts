import type { ParsedSpoolData, ParsedTagResult } from "./types";

const TIGERTAG_MEMORY_BYTES = 144;
const TIGERTAG_EPOCH_MS = Date.UTC(2000, 0, 1, 0, 0, 0);

const unitLabels: Record<number, string> = {
  1: "g",
  2: "kg"
};

const diameterLabels: Record<number, number> = {
  56: 1.75,
  221: 2.85
};

const knownMaterialIds: Record<number, string> = {
  5733: "TPU"
};

const knownTypeIds: Record<number, string> = {
  142: "filament",
  173: "resin"
};

type RecordLike = Record<string, unknown>;

type MemoryExtractionResult =
  | { kind: "none" }
  | { kind: "valid"; bytes: Uint8Array }
  | { kind: "invalid"; error: string };

export function parseTagPayload(input: unknown): ParsedTagResult {
  const raw = normalizeStringJson(input);
  const memory = extractMemoryBytes(raw);

  if (memory.kind === "invalid") {
    return invalidParseResult(raw, memory.error);
  }

  if (memory.kind === "valid") {
    return parseTigerTagMemory(raw, memory.bytes);
  }

  if (isRecord(raw)) {
    return parseStructuredPayload(raw, input);
  }

  return {
    ok: false,
    format: "unknown",
    raw: input,
    data: { customFields: {} },
    uniqueKey: `unknown:${Date.now()}`,
    warnings: ["Payload was not recognized as JSON or TigerTag memory data."],
    error: "Unsupported tag payload"
  };
}

function invalidParseResult(raw: unknown, error: string): ParsedTagResult {
  return {
    ok: false,
    format: "unknown",
    raw,
    data: { customFields: {} },
    uniqueKey: `invalid:${Date.now()}`,
    warnings: [error],
    error
  };
}

function parseTigerTagMemory(raw: unknown, memory: Uint8Array): ParsedTagResult {
  const warnings: string[] = [];
  if (memory.length > TIGERTAG_MEMORY_BYTES) {
    warnings.push(`TigerTag memory should be ${TIGERTAG_MEMORY_BYTES} bytes; received ${memory.length}. Using the first ${TIGERTAG_MEMORY_BYTES} bytes.`);
  }

  const bytes = memory.slice(0, TIGERTAG_MEMORY_BYTES);
  const rawRecord = isRecord(raw) ? raw : {};
  const tigerTagVersionId = readUInt32LE(bytes, 0);
  const productId = bytesToHex(bytes.slice(4, 8));
  const materialId = readUInt16LE(bytes, 8);
  const aspect1Id = bytes[10];
  const aspect2Id = bytes[11];
  const typeId = bytes[12];
  const diameterId = bytes[13];
  const brandId = readUInt16LE(bytes, 14);
  const color = `#${bytesToHex(bytes.slice(16, 20))}`;
  const weightValue = bytes[20] + (bytes[21] << 8) + (bytes[22] << 16);
  const unitId = bytes[23];
  const tempMin = readUInt16LE(bytes, 24);
  const tempMax = readUInt16LE(bytes, 26);
  const dryTemp = bytes[28] || undefined;
  const dryTime = bytes[29] || undefined;
  const timestampSeconds = readUInt32LE(bytes, 32);
  const metadataBytes = bytes.slice(48, 80);
  const metadataText = decodeMetadata(metadataBytes);
  const signature = bytesToHex(bytes.slice(80, 144));

  const structuredOverlay = readStructuredOverlay(rawRecord);
  const materialType = structuredOverlay.materialType ?? knownMaterialIds[materialId];

  const data: ParsedSpoolData = {
    uid: getString(rawRecord.uid),
    tagId: tigerTagVersionId.toString(16).toUpperCase().padStart(8, "0"),
    tigerTagVersionId,
    productId,
    materialId,
    aspect1Id,
    aspect2Id,
    typeId,
    diameterId,
    diameterMm: diameterLabels[diameterId],
    brandId,
    materialType,
    brand: structuredOverlay.brand,
    productName: structuredOverlay.productName,
    color,
    weight: {
      value: weightValue || undefined,
      unitId,
      unit: unitLabels[unitId]
    },
    nozzleTemperature: normalizeRange(tempMin, tempMax),
    bedTemperature: structuredOverlay.bedTemperature,
    drying: {
      temperatureC: dryTemp,
      timeHours: dryTime
    },
    printerProfileRefs: structuredOverlay.printerProfileRefs,
    sku: structuredOverlay.sku,
    ean: structuredOverlay.ean,
    timestamp: timestampSeconds ? new Date(TIGERTAG_EPOCH_MS + timestampSeconds * 1000).toISOString() : undefined,
    customFields: {
      typeLabel: knownTypeIds[typeId],
      metadataHex: bytesToHex(metadataBytes),
      metadataText,
      signature,
      rawMemoryLength: memory.length,
      ...structuredOverlay.customFields
    }
  };

  if (!materialType) warnings.push("Raw tag included a material id, but no material label was available without enrichment.");
  if (!data.brand) warnings.push("Brand is not stored as text in raw TigerTag memory; enrichment may resolve it from brandId.");
  if (!data.bedTemperature?.min && !data.bedTemperature?.max) warnings.push("TigerTag memory does not define bed temperature; mapping defaults will be used.");

  return {
    ok: true,
    format: "tigertag_memory",
    raw,
    data,
    uniqueKey: buildUniqueKey(data),
    warnings
  };
}

function parseStructuredPayload(raw: RecordLike, original: unknown): ParsedTagResult {
  const structured = readStructuredOverlay(raw);
  const data: ParsedSpoolData = {
    uid: getString(raw.uid),
    tagId: getString(raw.tagId) ?? getString(raw.tag_id),
    tigerTagVersionId: getNumber(raw.tigerTagVersionId),
    productId: normalizeProductId(getString(raw.productId) ?? getString(raw.product_id)),
    materialId: getNumber(raw.materialId) ?? getNumber(raw.material_id),
    aspect1Id: getNumber(raw.aspect1Id),
    aspect2Id: getNumber(raw.aspect2Id),
    typeId: getNumber(raw.typeId),
    diameterId: getNumber(raw.diameterId),
    diameterMm: getNumber(raw.diameterMm) ?? getNumber(getRecord(raw.filament)?.diameter),
    brandId: getNumber(raw.brandId),
    materialType: structured.materialType,
    brand: structured.brand,
    productName: structured.productName,
    color: structured.color,
    weight: structured.weight,
    nozzleTemperature: structured.nozzleTemperature,
    bedTemperature: structured.bedTemperature,
    drying: structured.drying,
    printerProfileRefs: structured.printerProfileRefs,
    sku: structured.sku,
    ean: structured.ean,
    timestamp: getString(raw.timestamp) ?? getString(raw.created_at),
    customFields: structured.customFields
  };

  const warnings = [];
  if (!data.materialType) warnings.push("No material type was provided; mapping will use conservative generic defaults.");
  if (!data.nozzleTemperature?.min && !data.nozzleTemperature?.max) warnings.push("No nozzle temperature range was provided.");

  return {
    ok: true,
    format: "structured_json",
    raw: original,
    data,
    uniqueKey: buildUniqueKey(data),
    warnings
  };
}

function readStructuredOverlay(raw: RecordLike) {
  const filament = getRecord(raw.filament);
  const nozzle = getRecord(raw.nozzle);
  const dryer = getRecord(raw.dryer);
  const metadata = getRecord(raw.metadata);
  const customFields = getRecord(raw.customFields) ?? getRecord(raw.custom_fields) ?? {};
  const profileRefs: Record<string, string> = {};
  const bambuId = getString(metadata?.bambuID) ?? getString(metadata?.bambuId) ?? getString(customFields.bambuID);
  const crealityId = getString(metadata?.crealityID) ?? getString(metadata?.crealityId);
  if (bambuId) profileRefs.bambu = bambuId;
  if (crealityId) profileRefs.creality = crealityId;

  return {
    materialType: normalizeMaterialName(
      getString(raw.materialType) ??
        getString(raw.material) ??
        getString(raw.series) ??
        getString(filament?.material)
    ),
    brand: getString(raw.brand),
    productName:
      getString(raw.productName) ??
      getString(raw.product_name) ??
      getString(raw.title) ??
      getString(raw.name),
    color: normalizeColor(getString(raw.color) ?? getString(filament?.color)),
    weight: {
      value: getNumber(raw.weight) ?? getNumber(raw.grams) ?? getNumber(filament?.weight) ?? getNumber(filament?.grams),
      unit: getString(raw.weightUnit) ?? "g"
    },
    nozzleTemperature: normalizeRange(
      getNumber(raw.nozzleTemperatureMin) ?? getNumber(raw.nozzle_temp_min) ?? getNumber(nozzle?.temp_min),
      getNumber(raw.nozzleTemperatureMax) ?? getNumber(raw.nozzle_temp_max) ?? getNumber(nozzle?.temp_max)
    ),
    bedTemperature: normalizeRange(
      getNumber(raw.bedTemperatureMin) ?? getNumber(raw.bed_temp_min),
      getNumber(raw.bedTemperatureMax) ?? getNumber(raw.bed_temp_max)
    ),
    drying: {
      temperatureC: getNumber(raw.dryTemp) ?? getNumber(raw.dry_temp) ?? getNumber(dryer?.temp),
      timeHours: getNumber(raw.dryTime) ?? getNumber(raw.dry_time) ?? getNumber(dryer?.time)
    },
    printerProfileRefs: Object.keys(profileRefs).length ? profileRefs : undefined,
    sku: getString(raw.sku),
    ean: getString(raw.ean) ?? getString(raw.barcode),
    customFields: {
      ...customFields,
      metadata,
      links: getRecord(raw.links)
    }
  };
}

function normalizeStringJson(input: unknown): unknown {
  if (typeof input !== "string") return input;
  const trimmed = input.trim();
  if (!trimmed) return input;
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

function extractMemoryBytes(input: unknown): MemoryExtractionResult {
  if (typeof input === "string") return decodeMemoryString(input);
  if (!isRecord(input)) return { kind: "none" };

  if (Array.isArray(input.memoryBytes)) {
    const invalid = input.memoryBytes.find((value) => !Number.isInteger(value) || Number(value) < 0 || Number(value) > 255);
    if (invalid !== undefined) return { kind: "invalid", error: "memoryBytes must contain only integer byte values from 0 through 255." };
    return validateMemoryLength(Uint8Array.from(input.memoryBytes.map((value) => Number(value))), "memoryBytes");
  }

  if (typeof input.memoryHex === "string") return decodeHexStrict(input.memoryHex, "memoryHex");
  if (typeof input.memoryBase64 === "string") return decodeBase64Strict(input.memoryBase64, "memoryBase64", true);
  if (typeof input.payload === "string") return decodeMemoryString(input.payload);
  if (isRecord(input.payload)) return extractMemoryBytes(input.payload);
  return { kind: "none" };
}

function decodeMemoryString(value: string): MemoryExtractionResult {
  const trimmed = value.trim();
  if (!trimmed) return { kind: "none" };

  const hex = trimmed.replace(/^0x/i, "").replace(/[\s:_-]/g, "");
  const looksLikeHex = /^0x/i.test(trimmed) || (/^[0-9a-fA-F\s:_-]+$/.test(trimmed) && hex.length >= TIGERTAG_MEMORY_BYTES * 2);
  if (looksLikeHex) return decodeHexStrict(trimmed, "memory string");

  return decodeBase64Strict(trimmed, "memory string", false);
}

function decodeHexStrict(hexInput: string, label: string): MemoryExtractionResult {
  const hex = hexInput.replace(/^0x/i, "").replace(/[\s:_-]/g, "");
  if (!hex) return { kind: "invalid", error: `${label} is empty.` };
  if (!/^[0-9a-fA-F]+$/.test(hex)) return { kind: "invalid", error: `${label} must contain only hexadecimal characters.` };
  if (hex.length % 2 !== 0) return { kind: "invalid", error: `${label} must contain an even number of hexadecimal characters.` };
  return validateMemoryLength(Uint8Array.from(Buffer.from(hex, "hex")), label);
}

function decodeBase64Strict(value: string, label: string, explicit: boolean): MemoryExtractionResult {
  const compact = value.replace(/\s/g, "");
  if (!compact) return explicit ? { kind: "invalid", error: `${label} is empty.` } : { kind: "none" };
  if (compact.length < 24) return explicit ? { kind: "invalid", error: `${label} is too short to contain TigerTag memory.` } : { kind: "none" };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    return explicit ? { kind: "invalid", error: `${label} must be valid base64.` } : { kind: "none" };
  }
  const padded = compact.padEnd(Math.ceil(compact.length / 4) * 4, "=");
  if (padded.length % 4 !== 0) return explicit ? { kind: "invalid", error: `${label} must be valid base64.` } : { kind: "none" };

  const decoded = Buffer.from(padded, "base64");
  const normalizedInput = compact.replace(/=+$/g, "");
  const normalizedRoundTrip = decoded.toString("base64").replace(/=+$/g, "");
  if (!decoded.length || normalizedInput !== normalizedRoundTrip) {
    return explicit ? { kind: "invalid", error: `${label} must be valid base64.` } : { kind: "none" };
  }

  return validateMemoryLength(Uint8Array.from(decoded), label);
}

function validateMemoryLength(bytes: Uint8Array, label: string): MemoryExtractionResult {
  if (bytes.length < TIGERTAG_MEMORY_BYTES) {
    return { kind: "invalid", error: `${label} must contain at least ${TIGERTAG_MEMORY_BYTES} bytes; received ${bytes.length}.` };
  }
  return { kind: "valid", bytes };
}


function readUInt16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] + (bytes[offset + 1] << 8);
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] + (bytes[offset + 1] << 8) + (bytes[offset + 2] << 16) + (bytes[offset + 3] << 24 >>> 0);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).toUpperCase().padStart(2, "0"))
    .join("");
}

function decodeMetadata(bytes: Uint8Array): string | undefined {
  const nonZero = Array.from(bytes).filter(Boolean);
  if (!nonZero.length) return undefined;
  const text = Buffer.from(bytes).toString("utf8").replace(/\0+$/g, "").trim();
  return text || undefined;
}

function normalizeRange(min?: number, max?: number) {
  return min || max ? { min: min || undefined, max: max || undefined } : undefined;
}

function normalizeColor(value?: string): string | undefined {
  if (!value) return undefined;
  const clean = value.trim().replace(/^#/, "").toUpperCase();
  if (!/^[0-9A-F]{6}([0-9A-F]{2})?$/.test(clean)) return value;
  return `#${clean.length === 6 ? `${clean}FF` : clean}`;
}

function normalizeMaterialName(value?: string): string | undefined {
  if (!value) return undefined;
  const upper = value.trim().toUpperCase();
  if (upper.includes("PLA")) return upper.includes("CF") ? "PLA-CF" : "PLA";
  if (upper.includes("PETG")) return "PETG";
  if (upper.includes("ABS")) return "ABS";
  if (upper.includes("ASA")) return "ASA";
  if (upper.includes("TPU")) return "TPU";
  if (upper.includes("PA")) return upper.includes("CF") ? "PA-CF" : "PA";
  if (upper.includes("PC")) return "PC";
  return upper;
}

function normalizeProductId(value?: string): string | undefined {
  if (!value) return undefined;
  return value.replace(/[^0-9a-fA-F]/g, "").toUpperCase() || value;
}

function buildUniqueKey(data: ParsedSpoolData): string {
  if (data.uid) return `uid:${data.uid}`;
  if (data.tagId && data.productId) return `tag:${data.tagId}:${data.productId}`;
  if (data.productId) return `product:${data.productId}`;
  if (data.sku) return `sku:${data.sku}`;
  const fallback = [data.materialType, data.brand, data.productName, data.color].filter(Boolean).join(":");
  return fallback ? `manual:${fallback}` : `manual:${Date.now()}`;
}

function isRecord(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getRecord(value: unknown): RecordLike | undefined {
  return isRecord(value) ? value : undefined;
}

function getString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function getNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}
