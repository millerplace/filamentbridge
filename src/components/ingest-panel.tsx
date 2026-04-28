"use client";

import { useState } from "react";
import { FlaskConical, Send } from "lucide-react";

const structuredSample = {
  sourceType: "mock",
  payload: {
    uid: "04AABBCCDDEE1122",
    productId: "12345678",
    materialType: "ABS",
    brand: "R3D",
    productName: "Coffee Color ABS",
    color: "#541D09FF",
    nozzleTemperature: { min: 240, max: 280 },
    bedTemperature: { min: 90, max: 100 },
    drying: { temperatureC: 70, timeHours: 8 },
    customFields: { bambuID: "GFB99" }
  }
};

const manualSample = {
  sourceType: "manual_form",
  payload: {
    materialType: "PLA",
    brand: "Generic",
    productName: "Manual PLA Test Spool",
    color: "#1F9D74FF",
    nozzleTemperatureMin: 195,
    nozzleTemperatureMax: 220,
    bedTemperatureMin: 50,
    bedTemperatureMax: 60,
    dryTemp: 45,
    dryTime: 4,
    sku: "MANUAL-PLA-001"
  }
};

export function IngestPanel() {
  const [payload, setPayload] = useState(JSON.stringify(structuredSample, null, 2));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<unknown>(null);

  async function ingest() {
    setBusy(true);
    setResult(null);
    try {
      const parsed = JSON.parse(payload);
      const response = await fetch("/api/tags/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed)
      });
      setResult(await response.json());
      window.dispatchEvent(new Event("filamentbridge:refresh"));
    } catch (error) {
      setResult({ ok: false, error: error instanceof Error ? error.message : "Invalid JSON" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-md border border-line bg-white shadow-soft">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">Manual/mock tag input</h2>
        <p className="mt-1 text-sm text-slate-600">Paste structured JSON or TigerTag memory fields. NFC can use the same API later.</p>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-panel"
            title="Load structured TigerTag sample"
            onClick={() => setPayload(JSON.stringify(structuredSample, null, 2))}
            type="button"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            Structured sample
          </button>
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-panel"
            title="Load manual form sample"
            onClick={() => setPayload(JSON.stringify(manualSample, null, 2))}
            type="button"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            Manual sample
          </button>
        </div>
        <textarea
          className="focus-ring min-h-[360px] w-full resize-y rounded-md border border-line bg-slate-50 p-3 font-mono text-xs leading-5"
          value={payload}
          onChange={(event) => setPayload(event.target.value)}
          spellCheck={false}
        />
        <button
          className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-md bg-cobalt px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          onClick={ingest}
          disabled={busy}
          type="button"
          title="Ingest and map payload"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {busy ? "Running workflow..." : "Ingest, map, preview"}
        </button>
        {result ? (
          <div className="rounded-md border border-line bg-panel p-3">
            <div className="mb-2 text-sm font-medium">Workflow result</div>
            <pre className="max-h-[360px] overflow-auto text-xs">{JSON.stringify(result, null, 2)}</pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}
