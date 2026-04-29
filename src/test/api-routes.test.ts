import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAmsPull } from "@/app/api/bambu/ams/route";
import { POST as postTagIngest } from "@/app/api/tags/ingest/route";
import { pullAndIngestBambuAmsScans, runTagSyncWorkflow } from "@/lib/sync-orchestrator";

vi.mock("@/lib/sync-orchestrator", () => ({
  pullAndIngestBambuAmsScans: vi.fn(),
  runTagSyncWorkflow: vi.fn()
}));

const mockedRunTagSyncWorkflow = vi.mocked(runTagSyncWorkflow);
const mockedPullAndIngestBambuAmsScans = vi.mocked(pullAndIngestBambuAmsScans);

describe("API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
