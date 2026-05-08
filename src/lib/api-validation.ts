import { z } from "zod";
import type { SourceType } from "./types";

const sourceTypes = ["pasted_json", "manual_form", "api", "mock", "nfc_hook", "bambu_ams"] as const satisfies readonly SourceType[];

const optionalBoolean = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return value;
}, z.boolean().optional());

function optionalInteger(min: number, max: number) {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "string" && value.trim()) return Number(value);
    return value;
  }, z.number().finite().int().min(min).max(max).optional());
}

function optionalTrimmedString(max: number) {
  return z.preprocess((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    }
    return value;
  }, z.string().max(max).nullable().optional());
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.string(), z.number().finite(), z.boolean(), z.null(), z.array(jsonValueSchema), z.record(jsonValueSchema)])
);

const settingKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((key) => !["__proto__", "prototype", "constructor"].includes(key), "Setting key is not allowed.");

const settingsRecordSchema = z.record(settingKeySchema, jsonValueSchema);

export const sourceTypeSchema = z.enum(sourceTypes);

export const bambuAmsRequestSchema = z
  .object({
    connectTimeoutMs: optionalInteger(1, 60_000),
    timeoutMs: optionalInteger(1, 120_000),
    settleMs: optionalInteger(0, 10_000),
    requestFullStatus: optionalBoolean,
    syncToPrinter: optionalBoolean
  })
  .strict();

export const printerUpdateSchema = z.object({
  name: optionalTrimmedString(100),
  ipAddress: optionalTrimmedString(255),
  serial: optionalTrimmedString(255),
  accessCode: optionalTrimmedString(255),
  port: optionalInteger(1, 65_535),
  username: optionalTrimmedString(100),
  dryRun: optionalBoolean,
  experimentalWrites: optionalBoolean
});

export type BambuAmsRequest = z.infer<typeof bambuAmsRequestSchema>;
export type PrinterUpdateRequest = z.infer<typeof printerUpdateSchema>;

export class RequestValidationError extends Error {
  readonly status = 400;

  constructor(
    message: string,
    readonly details: string[] = []
  ) {
    super(message);
    this.name = "RequestValidationError";
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new RequestValidationError("Request body must be valid JSON.");
  }
}

export async function readOptionalJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new RequestValidationError("Request body must be valid JSON.");
  }
}

export function parseTagIngestRequest(value: unknown): { sourceType: SourceType; payload: unknown } {
  if (typeof value === "string") {
    const payload = value.trim();
    if (!payload) throw new RequestValidationError("Tag ingest payload must not be empty.");
    return { sourceType: "api", payload };
  }

  if (!isPlainRecord(value)) {
    throw new RequestValidationError("Tag ingest request must be a JSON object or memory string.");
  }

  const sourceType = parseSchema(sourceTypeSchema.optional(), value.sourceType, "Invalid sourceType.") ?? "api";
  const hasPayload = Object.prototype.hasOwnProperty.call(value, "payload");
  const payload = hasPayload ? value.payload : value;

  if (payload === undefined || payload === null) {
    throw new RequestValidationError("Tag ingest payload is required.");
  }

  return { sourceType, payload };
}

export function parseSettingsRequest(value: unknown): Record<string, JsonValue> {
  if (!isPlainRecord(value)) {
    throw new RequestValidationError("Settings request must be a JSON object.");
  }

  if (Object.prototype.hasOwnProperty.call(value, "settings")) {
    if (!isPlainRecord(value.settings)) {
      throw new RequestValidationError("settings must be a JSON object.");
    }
    return parseSchema(settingsRecordSchema, value.settings, "Invalid settings payload.");
  }

  return parseSchema(settingsRecordSchema, value, "Invalid settings payload.");
}

export function parseSchema<TSchema extends z.ZodTypeAny>(schema: TSchema, value: unknown, message = "Invalid request body."): z.infer<TSchema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new RequestValidationError(
    message,
    result.error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
  );
}

export function responseForError(error: unknown, fallbackMessage: string): { body: { ok: false; error: string; details?: string[] }; status: number } {
  if (error instanceof RequestValidationError) {
    return {
      body: {
        ok: false,
        error: error.message,
        ...(error.details.length ? { details: error.details } : {})
      },
      status: error.status
    };
  }

  return {
    body: { ok: false, error: fallbackMessage },
    status: 500
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
