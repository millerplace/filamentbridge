import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAmsPull } from "@/app/api/bambu/ams/route";
import { POST as postPrinterSettings } from "@/app/api/printers/route";
import { POST as postSettings } from "@/app/api/settings/route";
import { POST as postTagIngest } from "@/app/api/tags/ingest/route";
import { prisma } from "@/lib/db";
import { getOrCreateDefaultPrinter, pullAndIngestBambuAmsScans, runTagSyncWorkflow } from "@/lib/sync-orchestrator";

vi.mock("@/lib/sync-orchestrator", () => ({
  getOrCreateDefaultPrinter: vi.fn(),
  pullAndIngestBambuAmsScans: vi.fn(),
  runTagSyncWorkflow: vi.fn()
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    appSetting: {
      findMany: vi.fn(),
      upsert: vi.fn()
    },
    printer: {
      update: vi.fn()
    }
  }
}));

const mockedRunTagSyncWorkflow = vi.mocked(runTagSyncWorkflow);
const mockedPullAndIngestBambuAmsScans = vi.mocked(pullAndIngestBambuAmsScans);
const mockedGetOrCreateDefaultPrinter = vi.mocked(getOrCreateDefaultPrinter);
const mockedPrinterUpdate = vi.mocked(prisma.printer.update);
const mockedAppSettingUpsert = vi.mocked(prisma.appSetting.upsert);

const existingPrinter = {
  id: "printer_1",
  name: "Bambu P1S",
  ipAddress: null,
  serial: null,
  accessCode: "existing-access-code",
  port: 8883,
  username: "bblp",
  dryRun: true,
  experimentalWrites: false,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z")
};

describe("API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetOrCreateDefaultPrinter.mockResolvedValue(existingPrinter as never);
    mockedPrinterUpdate.mockResolvedValue(existingPrinter as never);
    mockedAppSettingUpsert.mockResolvedValue({ key: "setting", value: "null" } as never);
  });

  it("passes tag ingest payloads and source types into the workflow", async () => {
    mockedRunTagSyncWorkflow.mockResolvedValue({ tagReadId: "read_1", spoolId: "spool_1" } as never);

    const response = await postTagIngest(
      new Request("http://test.local/api/tags/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "manual_form",
          payload: {
            uid: "tag-1",
            materialType: "PLA"
          }
        })
      })
    );

    expect(mockedRunTagSyncWorkflow).toHaveBeenCalledWith({ uid: "tag-1", materialType: "PLA" }, "manual_form");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ tagReadId: "read_1", spoolId: "spool_1" });
  });

  it("sanitizes unexpected ingest workflow errors", async () => {
    mockedRunTagSyncWorkflow.mockRejectedValue(new Error("database path leaked"));

    const response = await postTagIngest(
      new Request("http://test.local/api/tags/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "manual_form",
          payload: {
            uid: "tag-1",
            materialType: "PLA"
          }
        })
      })
    );

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toEqual({ ok: false, error: "Failed to ingest tag." });
  });

  it("returns a bad request response when ingest JSON cannot be read", async () => {
    mockedRunTagSyncWorkflow.mockRejectedValue(new Error("bad input"));

    const response = await postTagIngest(
      new Request("http://test.local/api/tags/ingest", {
        method: "POST",
        body: "{"
      })
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("JSON");
    expect(mockedRunTagSyncWorkflow).not.toHaveBeenCalled();
  });

  it("rejects unsupported ingest source types before workflow execution", async () => {
    const response = await postTagIngest(
      new Request("http://test.local/api/tags/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "external_script",
          payload: { uid: "tag-1" }
        })
      })
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("Invalid sourceType.");
    expect(mockedRunTagSyncWorkflow).not.toHaveBeenCalled();
  });

  it("coerces AMS pull options and defaults printer sync off", async () => {
    mockedPullAndIngestBambuAmsScans.mockResolvedValue({ ok: true, ingested: [] } as never);

    const response = await postAmsPull(
      new Request("http://test.local/api/bambu/ams", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          connectTimeoutMs: "750",
          timeoutMs: "1000",
          settleMs: "25",
          requestFullStatus: "false"
        })
      })
    );

    expect(mockedPullAndIngestBambuAmsScans).toHaveBeenCalledWith({
      connectTimeoutMs: 750,
      timeoutMs: 1000,
      settleMs: 25,
      requestFullStatus: false,
      syncToPrinter: false
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, ingested: [] });
  });

  it("rejects invalid AMS timeout values before pulling scans", async () => {
    const response = await postAmsPull(
      new Request("http://test.local/api/bambu/ams", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          connectTimeoutMs: "not-a-number"
        })
      })
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(mockedPullAndIngestBambuAmsScans).not.toHaveBeenCalled();
  });

  it("validates and saves printer settings without forcing booleans to true", async () => {
    mockedPrinterUpdate.mockResolvedValue({
      ...existingPrinter,
      ipAddress: "192.168.1.50",
      serial: "SERIAL123",
      port: 8884,
      dryRun: false,
      experimentalWrites: false
    } as never);

    const response = await postPrinterSettings(
      new Request("http://test.local/api/printers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Bambu P1S",
          ipAddress: "192.168.1.50",
          serial: "SERIAL123",
          port: "8884",
          username: "bblp",
          dryRun: false,
          experimentalWrites: false
        })
      })
    );

    expect(response.status).toBe(200);
    expect(mockedPrinterUpdate).toHaveBeenCalledWith({
      where: { id: "printer_1" },
      data: {
        name: "Bambu P1S",
        ipAddress: "192.168.1.50",
        serial: "SERIAL123",
        accessCode: "existing-access-code",
        port: 8884,
        username: "bblp",
        dryRun: false,
        experimentalWrites: false
      }
    });
    const body = await response.json();
    expect(body.accessCode).toBeNull();
    expect(body.accessCodeConfigured).toBe(true);
  });

  it("rejects invalid printer ports before updating the database", async () => {
    const response = await postPrinterSettings(
      new Request("http://test.local/api/printers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          port: "70000"
        })
      })
    );

    expect(response.status).toBe(400);
    expect(mockedGetOrCreateDefaultPrinter).not.toHaveBeenCalled();
    expect(mockedPrinterUpdate).not.toHaveBeenCalled();
  });

  it("validates settings keys before persisting values", async () => {
    const response = await postSettings(
      new Request("http://test.local/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          settings: {
            theme: "dark",
            nested: { enabled: true }
          }
        })
      })
    );

    expect(response.status).toBe(200);
    expect(mockedAppSettingUpsert).toHaveBeenCalledWith({
      where: { key: "theme" },
      create: { key: "theme", value: JSON.stringify("dark") },
      update: { value: JSON.stringify("dark") }
    });
    expect(mockedAppSettingUpsert).toHaveBeenCalledWith({
      where: { key: "nested" },
      create: { key: "nested", value: JSON.stringify({ enabled: true }) },
      update: { value: JSON.stringify({ enabled: true }) }
    });
  });

  it("rejects unsafe settings keys before persisting values", async () => {
    const response = await postSettings(
      new Request("http://test.local/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          settings: {
            constructor: "polluted"
          }
        })
      })
    );

    expect(response.status).toBe(400);
    expect(mockedAppSettingUpsert).not.toHaveBeenCalled();
  });
});
