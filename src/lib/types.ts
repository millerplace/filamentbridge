export type SourceType = "pasted_json" | "manual_form" | "api" | "mock" | "nfc_hook" | "bambu_ams";

export type TemperatureRange = {
  min?: number;
  max?: number;
};

export type DryingRecommendation = {
  temperatureC?: number;
  timeHours?: number;
};

export type FanSettings = {
  partCoolingPercent?: number;
  auxiliaryPercent?: number;
  chamberPercent?: number;
};

export type ParsedSpoolData = {
  uid?: string;
  tagId?: string;
  tigerTagVersionId?: number;
  productId?: string;
  materialId?: number;
  aspect1Id?: number;
  aspect2Id?: number;
  typeId?: number;
  diameterId?: number;
  diameterMm?: number;
  brandId?: number;
  materialType?: string;
  brand?: string;
  productName?: string;
  color?: string;
  weight?: {
    value?: number;
    unitId?: number;
    unit?: string;
  };
  nozzleTemperature?: TemperatureRange;
  bedTemperature?: TemperatureRange;
  drying?: DryingRecommendation;
  printerProfileRefs?: Record<string, string>;
  sku?: string;
  ean?: string;
  timestamp?: string;
  customFields: Record<string, unknown>;
};

export type ParsedTagResult = {
  ok: boolean;
  format: "tigertag_memory" | "structured_json" | "unknown";
  raw: unknown;
  data: ParsedSpoolData;
  uniqueKey: string;
  warnings: string[];
  error?: string;
};

export type EnrichmentResult = {
  status: "skipped" | "cache_hit" | "fetched" | "offline" | "error";
  data?: Record<string, unknown>;
  cacheKey?: string;
  sourceUrl?: string;
  error?: string;
};

export type MappingRuleInput = {
  id?: string;
  scope: "material" | "brand" | "spool";
  matcher: string;
  priority: number;
  enabled: boolean;
  settings: Partial<FilamentSettings>;
  notes?: string | null;
};

export type FilamentSettings = {
  filamentType?: string;
  category?: string;
  brand?: string;
  productName?: string;
  color?: string;
  nozzleTemperature?: TemperatureRange;
  bedTemperature?: TemperatureRange;
  fan?: FanSettings;
  drying?: DryingRecommendation;
  maxVolumetricSpeed?: number;
  bambuProfileId?: string;
  amsSlotTarget?: {
    amsId?: number;
    trayId?: number;
    externalSpool?: boolean;
  };
  notes: string[];
  warnings: string[];
  sourceTrace: string[];
};

export type MappingResult = {
  ok: boolean;
  settings: FilamentSettings;
  validationErrors: string[];
  appliedRules: string[];
};

export type BambuPrinterConfig = {
  id?: string;
  name?: string;
  ipAddress?: string | null;
  serial?: string | null;
  accessCode?: string | null;
  port?: number;
  username?: string;
  dryRun?: boolean;
  experimentalWrites?: boolean;
};

export type BambuSyncTarget = {
  amsId?: number;
  trayId?: number;
  externalSpool?: boolean;
};

export type BambuSyncPreview = {
  mode: "preview" | "dry_run" | "mqtt";
  topic?: string;
  payload: Record<string, unknown>;
  manualInstructions: string[];
  assumptions: string[];
};

export type BambuSyncResult = {
  ok: boolean;
  status: "preview" | "dry_run" | "sent" | "failed" | "skipped";
  preview: BambuSyncPreview;
  response?: Record<string, unknown>;
  error?: string;
};

export type BambuAmsTrayScan = {
  source: "ams" | "virtual_tray";
  amsId: number;
  trayId: number;
  occupied: boolean;
  trayUuid?: string;
  tagUid?: string;
  trayInfoIdx?: string;
  filamentType?: string;
  productName?: string;
  color?: string;
  nozzleTemperature?: TemperatureRange;
  bedTemperature?: TemperatureRange;
  remainingPercent?: number;
  weightGrams?: number;
  raw: Record<string, unknown>;
};

export type BambuAmsParseResult = {
  ok: boolean;
  scans: BambuAmsTrayScan[];
  warnings: string[];
  raw: unknown;
};

export type BambuAmsPullOptions = {
  connectTimeoutMs?: number;
  timeoutMs?: number;
  settleMs?: number;
  requestFullStatus?: boolean;
};

export type BambuAmsPullResult = {
  ok: boolean;
  status: "missing_config" | "received" | "empty" | "failed";
  scans: BambuAmsTrayScan[];
  warnings: string[];
  diagnostics?: string[];
  reports?: unknown[];
  error?: string;
};

export type WorkflowResult = {
  tagReadId: string;
  spoolId?: string;
  parsed: ParsedTagResult;
  enrichment: EnrichmentResult;
  mapping: MappingResult;
  sync: BambuSyncResult;
};

export type NfcTagSource = {
  name: string;
  read(): Promise<unknown>;
};
