import { describe, expect, it, vi } from "vitest";
import { BambuClient } from "@/lib/bambu-client";
import type { FilamentSettings } from "@/lib/types";

vi.mock("@/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}));

const plaSettings: FilamentSettings = {
  filamentType: "PLA",
  category: "filament",
  color: "#336699FF",
  nozzleTemperature: { min: 190, max: 220 },
  bedTemperature: { min: 55, max: 65 },
  maxVolumetricSpeed: 12,
  bambuProfileId: "GFL99",
  notes: [],
  warnings: [],
  sourceTrace: []
};

describe("BambuClient", () => {
  it("builds dry-run previews for the external spool by default", () => {
    const client = new BambuClient({ dryRun: true });
    const preview = client.preview(plaSettings);

    expect(preview.mode).toBe("dry_run");
    expect(preview.topic).toBeUndefined();
    expect(preview.payload.print).toMatchObject({
      command: "ams_filament_setting",
      ams_id: 255,
      tray_id: 254,
      tray_info_idx: "GFL99",
      tray_color: "336699FF",
      nozzle_temp_min: 190,
      nozzle_temp_max: 220,
      tray_type: "PLA"
    });
    expect(preview.manualInstructions.join(" ")).toContain("Set filament type to PLA.");
  });

  it("honors configured AMS slot targets and MQTT-ready printer config", () => {
    const client = new BambuClient({
      ipAddress: "192.168.1.50",
      serial: "ABC123",
      accessCode: "secret",
      dryRun: false,
      experimentalWrites: true
    });
    const preview = client.preview(plaSettings, { amsId: 0, trayId: 2, externalSpool: false });

    expect(preview.mode).toBe("mqtt");
    expect(preview.topic).toBe("device/ABC123/request");
    expect(preview.payload.print).toMatchObject({
      ams_id: 0,
      tray_id: 2
    });
  });

  it("falls back to preview sync when printer connection settings are incomplete", async () => {
    const client = new BambuClient({ dryRun: false, experimentalWrites: true });
    const result = await client.sync(plaSettings);

    expect(result.ok).toBe(true);
    expect(result.status).toBe("preview");
    expect(result.error).toBe("Printer config is incomplete; showing preview/manual flow.");
  });

  it("reports printer MQTT diagnostics when AMS pull connection fails", async () => {
    const client = new BambuClient({
      ipAddress: "127.0.0.1",
      serial: "ABC123",
      accessCode: "secret",
      port: 1
    });
    const result = await client.pullAmsScans({ connectTimeoutMs: 50 });

    expect(result.ok).toBe(false);
    expect(result.status).toBe("failed");
    expect(result.error).toBeTruthy();
    expect(result.diagnostics?.length).toBeGreaterThan(0);
  });
});
