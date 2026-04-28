import type { EnrichmentResult, FilamentSettings, MappingResult, MappingRuleInput, ParsedTagResult } from "./types";

const materialDefaults: Record<string, Partial<FilamentSettings>> = {
  PLA: {
    filamentType: "PLA",
    category: "filament",
    nozzleTemperature: { min: 190, max: 220 },
    bedTemperature: { min: 50, max: 60 },
    fan: { partCoolingPercent: 100, auxiliaryPercent: 40 },
    drying: { temperatureC: 45, timeHours: 4 },
    maxVolumetricSpeed: 12,
    bambuProfileId: "GFL99"
  },
  PETG: {
    filamentType: "PETG",
    category: "filament",
    nozzleTemperature: { min: 230, max: 250 },
    bedTemperature: { min: 70, max: 80 },
    fan: { partCoolingPercent: 45, auxiliaryPercent: 20 },
    drying: { temperatureC: 65, timeHours: 6 },
    maxVolumetricSpeed: 10,
    bambuProfileId: "GFG99"
  },
  ABS: {
    filamentType: "ABS",
    category: "filament",
    nozzleTemperature: { min: 240, max: 270 },
    bedTemperature: { min: 90, max: 100 },
    fan: { partCoolingPercent: 20, auxiliaryPercent: 20 },
    drying: { temperatureC: 70, timeHours: 8 },
    maxVolumetricSpeed: 12,
    bambuProfileId: "GFB99"
  },
  ASA: {
    filamentType: "ASA",
    category: "filament",
    nozzleTemperature: { min: 240, max: 270 },
    bedTemperature: { min: 90, max: 100 },
    fan: { partCoolingPercent: 20, auxiliaryPercent: 20 },
    drying: { temperatureC: 70, timeHours: 8 },
    maxVolumetricSpeed: 12,
    bambuProfileId: "GFB98"
  },
  TPU: {
    filamentType: "TPU",
    category: "filament",
    nozzleTemperature: { min: 210, max: 240 },
    bedTemperature: { min: 35, max: 45 },
    fan: { partCoolingPercent: 60, auxiliaryPercent: 0 },
    drying: { temperatureC: 55, timeHours: 8 },
    maxVolumetricSpeed: 4,
    bambuProfileId: "GFU99"
  },
  PA: {
    filamentType: "PA",
    category: "filament",
    nozzleTemperature: { min: 270, max: 290 },
    bedTemperature: { min: 90, max: 110 },
    fan: { partCoolingPercent: 30, auxiliaryPercent: 20 },
    drying: { temperatureC: 80, timeHours: 8 },
    maxVolumetricSpeed: 8,
    bambuProfileId: "GFN99"
  },
  "PLA-CF": {
    filamentType: "PLA-CF",
    category: "filament",
    nozzleTemperature: { min: 190, max: 230 },
    bedTemperature: { min: 50, max: 60 },
    fan: { partCoolingPercent: 80, auxiliaryPercent: 20 },
    drying: { temperatureC: 55, timeHours: 6 },
    maxVolumetricSpeed: 8,
    bambuProfileId: "GFL98"
  },
  "PA-CF": {
    filamentType: "PA-CF",
    category: "filament",
    nozzleTemperature: { min: 270, max: 300 },
    bedTemperature: { min: 90, max: 110 },
    fan: { partCoolingPercent: 20, auxiliaryPercent: 20 },
    drying: { temperatureC: 80, timeHours: 12 },
    maxVolumetricSpeed: 6,
    bambuProfileId: "GFN98"
  },
  PC: {
    filamentType: "PC",
    category: "filament",
    nozzleTemperature: { min: 260, max: 290 },
    bedTemperature: { min: 100, max: 110 },
    fan: { partCoolingPercent: 20, auxiliaryPercent: 20 },
    drying: { temperatureC: 80, timeHours: 8 },
    maxVolumetricSpeed: 8,
    bambuProfileId: "GFC99"
  }
};

export function resolveFilamentSettings(
  parsed: ParsedTagResult,
  enrichment: EnrichmentResult,
  rules: MappingRuleInput[] = [],
  manualOverrides: Partial<FilamentSettings> = {}
): MappingResult {
  const appliedRules: string[] = [];
  const material = normalizeMaterial(parsed.data.materialType ?? readEnrichedString(enrichment.data, ["filament", "material"]));
  const settings: FilamentSettings = {
    notes: [],
    warnings: [...parsed.warnings],
    sourceTrace: ["parsed_tag"]
  };

  if (material && materialDefaults[material]) {
    mergeSettings(settings, materialDefaults[material]);
    appliedRules.push(`default:${material}`);
    settings.sourceTrace.push(`material_default:${material}`);
  } else {
    mergeSettings(settings, {
      filamentType: material,
      category: "filament",
      nozzleTemperature: { min: 200, max: 240 },
      bedTemperature: { min: 50, max: 70 },
      fan: { partCoolingPercent: 60 },
      drying: { temperatureC: 50, timeHours: 4 },
      maxVolumetricSpeed: 8,
      bambuProfileId: "GFL99"
    });
    settings.warnings.push("No exact material default matched; using conservative generic filament defaults.");
    appliedRules.push("default:generic");
  }

  mergeSettings(settings, {
    filamentType: material ?? settings.filamentType,
    brand: parsed.data.brand ?? readEnrichedString(enrichment.data, ["brand"]),
    productName: parsed.data.productName ?? readEnrichedString(enrichment.data, ["title"]) ?? readEnrichedString(enrichment.data, ["name"]),
    color: parsed.data.color ?? readEnrichedString(enrichment.data, ["filament", "color"]),
    nozzleTemperature:
      mergeRange(settings.nozzleTemperature, parsed.data.nozzleTemperature) ??
      mergeRange(settings.nozzleTemperature, readEnrichedRange(enrichment.data, "nozzle")),
    bedTemperature: mergeRange(settings.bedTemperature, parsed.data.bedTemperature),
    drying: {
      temperatureC: parsed.data.drying?.temperatureC ?? readEnrichedNumber(enrichment.data, ["dryer", "temp"]) ?? settings.drying?.temperatureC,
      timeHours: parsed.data.drying?.timeHours ?? readEnrichedNumber(enrichment.data, ["dryer", "time"]) ?? settings.drying?.timeHours
    },
    bambuProfileId: parsed.data.printerProfileRefs?.bambu ?? readEnrichedString(enrichment.data, ["metadata", "bambuID"]) ?? settings.bambuProfileId,
    amsSlotTarget: readAmsSlotTarget(parsed.data.customFields)
  });
  settings.sourceTrace.push("tag_and_enrichment_values");

  const matchingRules = rules
    .filter((rule) => rule.enabled)
    .filter((rule) => ruleMatches(rule, parsed, settings))
    .sort((a, b) => a.priority - b.priority);

  for (const rule of matchingRules) {
    mergeSettings(settings, rule.settings);
    appliedRules.push(`${rule.scope}:${rule.matcher}`);
    settings.sourceTrace.push(`mapping_rule:${rule.scope}:${rule.matcher}`);
  }

  if (Object.keys(manualOverrides).length) {
    mergeSettings(settings, manualOverrides);
    appliedRules.push("manual:overrides");
    settings.sourceTrace.push("manual_overrides");
  }

  const validationErrors = validateSettings(settings);
  return {
    ok: validationErrors.length === 0,
    settings,
    validationErrors,
    appliedRules
  };
}

export function defaultMappingRules(): MappingRuleInput[] {
  return Object.entries(materialDefaults).map(([matcher, settings]) => ({
    scope: "material",
    matcher,
    priority: 10,
    enabled: true,
    settings
  }));
}

function ruleMatches(rule: MappingRuleInput, parsed: ParsedTagResult, settings: FilamentSettings): boolean {
  const matcher = rule.matcher.trim().toLowerCase();
  if (!matcher) return false;
  if (rule.scope === "material") return (settings.filamentType ?? parsed.data.materialType ?? "").toLowerCase() === matcher;
  if (rule.scope === "brand") return (settings.brand ?? parsed.data.brand ?? "").toLowerCase() === matcher;
  if (rule.scope === "spool") {
    return [parsed.uniqueKey, parsed.data.uid, parsed.data.tagId, parsed.data.productId, parsed.data.sku]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase() === matcher);
  }
  return false;
}

function mergeSettings(target: FilamentSettings, update: Partial<FilamentSettings>) {
  if (update.filamentType !== undefined) target.filamentType = update.filamentType;
  if (update.category !== undefined) target.category = update.category;
  if (update.brand !== undefined) target.brand = update.brand;
  if (update.productName !== undefined) target.productName = update.productName;
  if (update.color !== undefined) target.color = normalizeColor(update.color);
  if (update.nozzleTemperature) target.nozzleTemperature = mergeRange(target.nozzleTemperature, update.nozzleTemperature);
  if (update.bedTemperature) target.bedTemperature = mergeRange(target.bedTemperature, update.bedTemperature);
  if (update.fan) target.fan = { ...target.fan, ...update.fan };
  if (update.drying) target.drying = { ...target.drying, ...update.drying };
  if (update.maxVolumetricSpeed !== undefined) target.maxVolumetricSpeed = update.maxVolumetricSpeed;
  if (update.bambuProfileId !== undefined) target.bambuProfileId = update.bambuProfileId;
  if (update.amsSlotTarget) target.amsSlotTarget = { ...target.amsSlotTarget, ...update.amsSlotTarget };
  if (update.notes?.length) target.notes.push(...update.notes);
  if (update.warnings?.length) target.warnings.push(...update.warnings);
  if (update.sourceTrace?.length) target.sourceTrace.push(...update.sourceTrace);
}

function mergeRange(base?: { min?: number; max?: number }, update?: { min?: number; max?: number }) {
  if (!base && !update) return undefined;
  return {
    min: update?.min ?? base?.min,
    max: update?.max ?? base?.max
  };
}

function validateSettings(settings: FilamentSettings): string[] {
  const errors: string[] = [];
  if (!settings.filamentType) errors.push("Missing filament type.");
  if (!settings.nozzleTemperature?.min && !settings.nozzleTemperature?.max) errors.push("Missing nozzle temperature.");
  if (settings.nozzleTemperature?.min && settings.nozzleTemperature?.max && settings.nozzleTemperature.min > settings.nozzleTemperature.max) {
    errors.push("Nozzle minimum temperature is greater than maximum temperature.");
  }
  if ((settings.nozzleTemperature?.max ?? 0) > 300) errors.push("Nozzle temperature exceeds the P1S hotend limit of 300 C.");
  if ((settings.bedTemperature?.max ?? 0) > 120) errors.push("Bed temperature exceeds conservative P1S limits.");
  if ((settings.maxVolumetricSpeed ?? 0) < 0) errors.push("Max volumetric speed cannot be negative.");
  return errors;
}

function normalizeMaterial(value?: string): string | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  if (upper.includes("PLA") && upper.includes("CF")) return "PLA-CF";
  if (upper.includes("PA") && upper.includes("CF")) return "PA-CF";
  if (upper.includes("PETG")) return "PETG";
  if (upper.includes("PLA")) return "PLA";
  if (upper.includes("ABS")) return "ABS";
  if (upper.includes("ASA")) return "ASA";
  if (upper.includes("TPU")) return "TPU";
  if (upper.includes("PA")) return "PA";
  if (upper.includes("PC")) return "PC";
  return upper.trim();
}

function normalizeColor(value?: string): string | undefined {
  if (!value) return undefined;
  const clean = value.replace(/^#/, "").toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return `#${clean}FF`;
  if (/^[0-9A-F]{8}$/.test(clean)) return `#${clean}`;
  return value;
}

function readEnrichedRange(data: Record<string, unknown> | undefined, key: string) {
  const record = readRecord(data, [key]);
  if (!record) return undefined;
  return {
    min: readNumber(record.temp_min),
    max: readNumber(record.temp_max)
  };
}

function readEnrichedString(data: Record<string, unknown> | undefined, path: string[]): string | undefined {
  const value = readPath(data, path);
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readEnrichedNumber(data: Record<string, unknown> | undefined, path: string[]): number | undefined {
  return readNumber(readPath(data, path));
}

function readAmsSlotTarget(data: Record<string, unknown> | undefined) {
  const record = readRecord(data, ["amsSlotTarget"]);
  if (!record) return undefined;
  const externalSpool = readBoolean(record.externalSpool);
  const amsId = readNumber(record.amsId);
  const trayId = readNumber(record.trayId);
  if (amsId === undefined && trayId === undefined && externalSpool === undefined) return undefined;
  return { amsId, trayId, externalSpool };
}

function readRecord(data: Record<string, unknown> | undefined, path: string[]) {
  const value = readPath(data, path);
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function readPath(data: Record<string, unknown> | undefined, path: string[]): unknown {
  let cursor: unknown = data;
  for (const segment of path) {
    if (!cursor || typeof cursor !== "object" || Array.isArray(cursor)) return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

function readNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function readBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return undefined;
}
