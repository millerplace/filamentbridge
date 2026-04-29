import mqtt, { type MqttClient } from "mqtt";
import { parseBambuAmsReport } from "./bambu-ams-parser";
import { logger } from "./logger";
import type {
  BambuAmsPullOptions,
  BambuAmsPullResult,
  BambuAmsTrayScan,
  BambuPrinterConfig,
  BambuSyncPreview,
  BambuSyncResult,
  BambuSyncTarget,
  FilamentSettings
} from "./types";

export class BambuClient {
  constructor(private readonly printer: BambuPrinterConfig) {}

  preview(settings: FilamentSettings, target: BambuSyncTarget = {}): BambuSyncPreview {
    const payload = this.buildAmsFilamentSettingPayload(settings, target);
    return {
      mode: this.printer.dryRun === false && this.printer.experimentalWrites ? "mqtt" : "dry_run",
      topic: this.printer.serial ? `device/${this.printer.serial}/request` : undefined,
      payload,
      manualInstructions: [
        "Open Bambu Studio or Bambu Handy on the local network.",
        "Select the external spool or the intended AMS slot.",
        `Set filament type to ${settings.filamentType ?? "the mapped filament type"}.`,
        settings.color ? `Set color to ${settings.color}.` : "Set the closest color available.",
        settings.nozzleTemperature?.min || settings.nozzleTemperature?.max
          ? `Use nozzle range ${settings.nozzleTemperature.min ?? "?"}-${settings.nozzleTemperature.max ?? "?"} C.`
          : "Confirm the nozzle temperature range from the preview.",
        settings.bedTemperature?.min || settings.bedTemperature?.max
          ? `Use bed range ${settings.bedTemperature.min ?? "?"}-${settings.bedTemperature.max ?? "?"} C.`
          : "Confirm the bed temperature range from the preview."
      ],
      assumptions: [
        "Bambu spool-setting writes use reverse-engineered MQTT behavior.",
        "Newer firmware may require LAN Only mode with Developer Mode enabled for filament-setting commands.",
        "The bridge defaults to dry-run mode and records the exact outgoing payload for review."
      ]
    };
  }

  async status(): Promise<{
    ok: boolean;
    status: "configured" | "missing_config" | "connected" | "failed";
    diagnostics?: string[];
    error?: string;
  }> {
    if (!this.hasConnectionConfig()) return { ok: false, status: "missing_config", error: "Printer IP, serial, or access code is missing." };
    const client = this.createClient();
    try {
      await connectClient(client, 5000);
      client.end(true);
      return { ok: true, status: "connected" };
    } catch (error) {
      client.end(true);
      return {
        ok: false,
        status: "failed",
        diagnostics: describeMqttFailure(error),
        error: error instanceof Error ? error.message : "Unknown MQTT connection error"
      };
    }
  }

  async pullAmsScans(options: BambuAmsPullOptions = {}): Promise<BambuAmsPullResult> {
    if (!this.hasConnectionConfig()) {
      return {
        ok: false,
        status: "missing_config",
        scans: [],
        warnings: [],
        error: "Printer IP, serial, or access code is missing."
      };
    }

    const client = this.createClient(options.connectTimeoutMs ?? 5000);
    const reportTopic = `device/${this.printer.serial}/report`;
    const requestTopic = `device/${this.printer.serial}/request`;
    const timeoutMs = options.timeoutMs ?? 10000;
    const settleMs = options.settleMs ?? 750;

    try {
      await connectClient(client, 6000);
      await subscribe(client, reportTopic, 3000);
      const reportPromise = collectAmsReports(client, timeoutMs, settleMs);

      if (options.requestFullStatus !== false) {
        await publish(
          client,
          requestTopic,
          JSON.stringify({
            pushing: {
              sequence_id: String(Date.now()).slice(-8),
              command: "pushall"
            }
          }),
          3000
        );
      }

      const collected = await reportPromise;
      client.end(true);
      const scans = Array.from(collected.scansBySlot.values());
      return {
        ok: scans.length > 0,
        status: scans.length > 0 ? "received" : "empty",
        scans,
        warnings: collected.warnings,
        reports: collected.reports
      };
    } catch (error) {
      client.end(true);
      return {
        ok: false,
        status: "failed",
        scans: [],
        warnings: [],
        diagnostics: describeMqttFailure(error),
        error: error instanceof Error ? error.message : "Unknown MQTT AMS pull error"
      };
    }
  }

  async sync(settings: FilamentSettings, target: BambuSyncTarget = {}): Promise<BambuSyncResult> {
    const preview = this.preview(settings, target);
    logger.info({ payload: preview.payload, topic: preview.topic }, "Prepared Bambu sync payload");

    if (!this.hasConnectionConfig()) {
      return {
        ok: true,
        status: "preview",
        preview,
        error: "Printer config is incomplete; showing preview/manual flow."
      };
    }

    if (this.printer.dryRun !== false || !this.printer.experimentalWrites) {
      return {
        ok: true,
        status: "dry_run",
        preview
      };
    }

    const topic = preview.topic;
    if (!topic) {
      return { ok: false, status: "failed", preview, error: "Missing MQTT request topic." };
    }

    const client = this.createClient();
    const reportTopic = `device/${this.printer.serial}/report`;
    const sequenceId = readSequenceId(preview.payload);

    try {
      await connectClient(client, 6000);
      await subscribe(client, reportTopic, 3000);
      const reportPromise = waitForReport(client, sequenceId, 9000);
      await publish(client, topic, JSON.stringify(preview.payload), 3000);
      const response = await reportPromise;
      client.end(true);
      const success = String(readNested(response, ["print", "result"]) ?? "").toLowerCase() === "success";
      return {
        ok: success,
        status: success ? "sent" : "failed",
        preview,
        response,
        error: success ? undefined : "Printer did not report success for the filament-setting command."
      };
    } catch (error) {
      client.end(true);
      return {
        ok: false,
        status: "failed",
        preview,
        error: error instanceof Error ? error.message : "Unknown MQTT sync error"
      };
    }
  }

  buildAmsFilamentSettingPayload(settings: FilamentSettings, target: BambuSyncTarget = {}) {
    const externalSpool = target.externalSpool ?? settings.amsSlotTarget?.externalSpool ?? true;
    const amsId = target.amsId ?? settings.amsSlotTarget?.amsId ?? (externalSpool ? 255 : 0);
    const trayId = target.trayId ?? settings.amsSlotTarget?.trayId ?? (externalSpool ? 254 : 0);
    const sequenceId = String(Date.now()).slice(-8);
    const nozzleMin = Math.round(settings.nozzleTemperature?.min ?? settings.nozzleTemperature?.max ?? 0);
    const nozzleMax = Math.round(settings.nozzleTemperature?.max ?? settings.nozzleTemperature?.min ?? 0);
    const trayType = settings.filamentType ?? "PLA";
    const trayInfoIdx = settings.bambuProfileId ?? genericBambuProfile(trayType);

    return {
      print: {
        sequence_id: sequenceId,
        command: "ams_filament_setting",
        ams_id: amsId,
        tray_id: trayId,
        tray_info_idx: trayInfoIdx,
        tray_color: normalizeBambuColor(settings.color),
        nozzle_temp_min: nozzleMin,
        nozzle_temp_max: nozzleMax,
        tray_type: trayType
      }
    };
  }

  private createClient(connectTimeoutMs = 5000): MqttClient {
    return mqtt.connect({
      protocol: "mqtts",
      host: this.printer.ipAddress ?? undefined,
      port: this.printer.port ?? 8883,
      username: this.printer.username ?? "bblp",
      password: this.printer.accessCode ?? undefined,
      clientId: `filamentbridge_${Math.random().toString(16).slice(2)}`,
      reconnectPeriod: 0,
      connectTimeout: connectTimeoutMs,
      rejectUnauthorized: false
    });
  }

  private hasConnectionConfig(): boolean {
    return Boolean(this.printer.ipAddress && this.printer.serial && this.printer.accessCode);
  }
}

function genericBambuProfile(material: string): string {
  const key = material.toUpperCase();
  if (key.includes("PETG")) return "GFG99";
  if (key.includes("ABS")) return "GFB99";
  if (key.includes("ASA")) return "GFB98";
  if (key.includes("TPU")) return "GFU99";
  if (key.includes("PA-CF")) return "GFN98";
  if (key.includes("PA")) return "GFN99";
  if (key.includes("PC")) return "GFC99";
  if (key.includes("PLA-CF")) return "GFL98";
  return "GFL99";
}

function normalizeBambuColor(color?: string): string {
  const clean = (color ?? "#FFFFFFFF").replace(/^#/, "").toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return `${clean}FF`;
  if (/^[0-9A-F]{8}$/.test(clean)) return clean;
  return "FFFFFFFF";
}

function describeMqttFailure(error: unknown): string[] {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("connack") || message.includes("timed out") || message.includes("timeout")) {
    if (message.includes("subscribe")) {
      return [
        "The app connected to the printer MQTT port, but subscribing to the printer report topic timed out.",
        "This can happen when the printer MQTT service is busy, restarting, or closing local-client sessions.",
        "Wait a few seconds, close other local printer clients, then try Pull AMS again."
      ];
    }

    if (message.includes("publish")) {
      return [
        "The app connected to the printer MQTT port, but publishing the AMS status request timed out.",
        "This can happen when the printer accepts TCP but the MQTT service stops processing the local client session.",
        "Retry after closing other printer clients or rebooting the printer."
      ];
    }

    return [
      "The printer settings are saved, but the app did not receive an MQTT connection acknowledgement from the printer.",
      "Check that the printer is powered on, reachable at the configured IP address, and listening on the configured MQTT port.",
      "If TCP reaches the printer but MQTT still times out, refresh the Bambu LAN access code and confirm LAN-only or developer-mode requirements for your firmware."
    ];
  }

  if (message.includes("not authorized") || message.includes("bad username") || message.includes("auth")) {
    return [
      "The printer rejected the MQTT credentials.",
      "Confirm the username is bblp and replace the saved LAN access code with the current code from the printer."
    ];
  }

  return [
    "The app could not complete the printer MQTT pull.",
    "Check printer network reachability, IP address, port, serial number, and LAN access code."
  ];
}

function connectClient(client: MqttClient, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      client.off("connect", onConnect);
      client.off("error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("MQTT connection timed out."));
    }, timeoutMs);
    client.once("connect", onConnect);
    client.once("error", onError);
  });
}

function subscribe(client: MqttClient, topic: string, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`MQTT subscribe timed out for ${topic}.`));
    }, timeoutMs);
    client.subscribe(topic, { qos: 0 }, (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    });
  });
}

function publish(client: MqttClient, topic: string, message: string, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`MQTT publish timed out for ${topic}.`));
    }, timeoutMs);
    client.publish(topic, message, { qos: 0 }, (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    });
  });
}

function waitForReport(client: MqttClient, sequenceId: string | undefined, timeoutMs: number) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timeout = setTimeout(() => {
      client.off("message", onMessage);
      reject(new Error("Timed out waiting for Bambu command report."));
    }, timeoutMs);

    function onMessage(_topic: string, payload: Buffer) {
      try {
        const parsed = JSON.parse(payload.toString()) as Record<string, unknown>;
        const reportSequence = readNested(parsed, ["print", "sequence_id"]);
        const command = readNested(parsed, ["print", "command"]);
        if ((!sequenceId || reportSequence === sequenceId) && command === "ams_filament_setting") {
          clearTimeout(timeout);
          client.off("message", onMessage);
          resolve(parsed);
        }
      } catch {
        // Ignore non-JSON reports.
      }
    }

    client.on("message", onMessage);
  });
}

function collectAmsReports(client: MqttClient, timeoutMs: number, settleMs: number) {
  return new Promise<{
    scansBySlot: Map<string, BambuAmsTrayScan>;
    warnings: string[];
    reports: unknown[];
  }>((resolve) => {
    const scansBySlot = new Map<string, BambuAmsTrayScan>();
    const warnings: string[] = [];
    const reports: unknown[] = [];
    let settleTimeout: NodeJS.Timeout | undefined;

    const timeout = setTimeout(done, timeoutMs);

    function done() {
      clearTimeout(timeout);
      if (settleTimeout) clearTimeout(settleTimeout);
      client.off("message", onMessage);
      resolve({ scansBySlot, warnings, reports });
    }

    function scheduleSettle() {
      if (settleTimeout) clearTimeout(settleTimeout);
      settleTimeout = setTimeout(done, settleMs);
    }

    function onMessage(_topic: string, payload: Buffer) {
      try {
        const parsed = JSON.parse(payload.toString()) as unknown;
        const ams = parseBambuAmsReport(parsed);
        if (!ams.scans.length) return;
        reports.push(ams.raw);
        warnings.push(...ams.warnings);
        for (const scan of ams.scans) {
          scansBySlot.set(`${scan.source}:${scan.amsId}:${scan.trayId}`, scan);
        }
        scheduleSettle();
      } catch {
        // Ignore non-JSON reports.
      }
    }

    client.on("message", onMessage);
  });
}

function readSequenceId(payload: Record<string, unknown>): string | undefined {
  const value = readNested(payload, ["print", "sequence_id"]);
  return typeof value === "string" ? value : undefined;
}

function readNested(payload: Record<string, unknown>, path: string[]): unknown {
  let cursor: unknown = payload;
  for (const segment of path) {
    if (!cursor || typeof cursor !== "object" || Array.isArray(cursor)) return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}
