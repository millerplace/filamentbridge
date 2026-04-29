"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, RefreshCw, TriangleAlert } from "lucide-react";

type RecordMap = Record<string, unknown>;

type Snapshot = {
  printer: RecordMap;
  tagReads: Array<RecordMap>;
  spools: Array<RecordMap>;
  syncEvents: Array<RecordMap>;
  latestMapping?: unknown;
  preview?: unknown;
};

export function StatusPanel({ initialSnapshot }: { initialSnapshot: Snapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [busy, setBusy] = useState(false);
  const [amsBusy, setAmsBusy] = useState(false);
  const [amsPull, setAmsPull] = useState<unknown>(null);

  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch("/api/tags/recent", { cache: "no-store" });
      setSnapshot(await response.json());
    } finally {
      setBusy(false);
    }
  }

  async function pullAmsScans() {
    setAmsBusy(true);
    try {
      const response = await fetch("/api/bambu/ams", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          connectTimeoutMs: 5000,
          timeoutMs: 8000,
          settleMs: 500,
          requestFullStatus: true,
          syncToPrinter: false
        })
      });
      setAmsPull(await response.json());
      await refresh();
    } finally {
      setAmsBusy(false);
    }
  }

  useEffect(() => {
    const listener = () => refresh();
    window.addEventListener("filamentbridge:refresh", listener);
    return () => window.removeEventListener("filamentbridge:refresh", listener);
  }, []);

  const lastTag = snapshot.tagReads[0];
  const lastSpool = snapshot.spools[0];
  const dryRun = Boolean(snapshot.printer.dryRun) || !snapshot.printer.experimentalWrites;
  const printerReady = Boolean(snapshot.printer.ipAddress && snapshot.printer.serial && snapshot.printer.accessCodeConfigured);

  return (
    <div className="space-y-5">
      <section className="rounded-md border border-line bg-white shadow-soft">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">Status</h2>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className="focus-ring inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-panel disabled:opacity-60"
              onClick={pullAmsScans}
              disabled={amsBusy || !printerReady}
              type="button"
              title="Pull latest Bambu AMS RFID tray scans"
            >
              <RefreshCw className={`h-4 w-4 ${amsBusy ? "animate-spin" : ""}`} aria-hidden="true" />
              Pull AMS
            </button>
            <button
              className="focus-ring inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-panel disabled:opacity-60"
              onClick={refresh}
              disabled={busy}
              type="button"
              title="Refresh dashboard"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
        <div className="grid gap-3 p-4 md:grid-cols-3">
          <StatusTile label="Printer settings" ok={printerReady} value={printerReady ? "Saved" : "Needs settings"} />
          <StatusTile label="Write mode" ok={dryRun} value={dryRun ? "Dry-run" : "Experimental live"} warn={!dryRun} />
          <StatusTile label="Last workflow" ok={lastTag?.status === "complete"} value={String(lastTag?.status ?? "No tag reads")} />
        </div>
      </section>

      {amsBusy || amsPull ? <AmsPullStatusCard value={amsPull} busy={amsBusy} /> : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <LastTagReadCard tagRead={lastTag} />
        <LastSpoolCard spool={lastSpool} />
        <JsonCard title="Resolved mapped settings" value={snapshot.latestMapping ?? { status: "No mapping yet" }} />
        <JsonCard title="Bambu preview/export" value={snapshot.preview ?? { status: "Preview appears after first mapped spool" }} />
      </div>

      <section className="rounded-md border border-line bg-white shadow-soft">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">Recent audit events</h2>
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-panel text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Step</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Created</th>
                <th className="px-4 py-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.syncEvents.map((event) => (
                <tr key={String(event.id)} className="border-t border-line">
                  <td className="px-4 py-2 font-medium">{String(event.mode)}</td>
                  <td className="px-4 py-2">{String(event.status)}</td>
                  <td className="px-4 py-2 text-slate-600">{formatDate(event.createdAt)}</td>
                  <td className="px-4 py-2 text-ember">{String(event.error ?? "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function AmsPullStatusCard({ value, busy }: { value: unknown; busy: boolean }) {
  const root = getRecord(value);
  const pull = getRecord(root?.pull);
  const ok = Boolean(root?.ok);
  const status = busy ? "Connecting to printer MQTT" : ok ? "AMS pull received" : `AMS pull ${String(pull?.status ?? "failed")}`;
  const error = pull?.error ?? root?.error;
  const diagnostics = Array.isArray(pull?.diagnostics) ? pull.diagnostics : [];
  const scans = Array.isArray(pull?.scans) ? pull.scans.length : 0;
  const reports = Array.isArray(pull?.reports) ? pull.reports.length : 0;

  return (
    <section className={`rounded-md border bg-white shadow-soft ${ok ? "border-line" : "border-amber-200"}`}>
      <div className="flex flex-col gap-2 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold">Last AMS pull</h2>
        <span className={`rounded-md px-2 py-1 text-xs font-medium ${ok ? "bg-emerald-50 text-mint" : "bg-amber-50 text-ember"}`}>
          {status}
        </span>
      </div>
      <div className="space-y-3 p-4 text-sm">
        {busy ? (
          <p className="text-slate-700">Waiting for the printer to accept the MQTT connection and publish AMS tray data.</p>
        ) : null}
        {!busy && error ? <p className="font-medium text-ember">{String(error)}</p> : null}
        {!busy ? (
          <dl className="grid gap-3 sm:grid-cols-3">
            <SummaryMetric label="Reports received" value={reports} />
            <SummaryMetric label="Tray scans parsed" value={scans} />
            <SummaryMetric label="Spools ingested" value={Array.isArray(root?.ingested) ? root.ingested.length : 0} />
          </dl>
        ) : null}
        {diagnostics.length ? (
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {diagnostics.map((item) => (
              <li key={String(item)}>{String(item)}</li>
            ))}
          </ul>
        ) : null}
        {value ? (
          <details className="rounded-md border border-line bg-panel">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Raw AMS pull JSON</summary>
            <JsonBlock value={value} embedded />
          </details>
        ) : null}
      </div>
    </section>
  );
}

function SummaryMetric({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-md border border-line bg-panel px-3 py-2">
      <dt className="text-xs uppercase text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-ink">{String(value)}</dd>
    </div>
  );
}

function StatusTile({ label, value, ok, warn }: { label: string; value: string; ok: boolean; warn?: boolean }) {
  const Icon = ok && !warn ? CheckCircle2 : TriangleAlert;
  return (
    <div className="rounded-md border border-line bg-panel p-3">
      <div className="flex items-center gap-2 text-xs uppercase text-slate-500">
        <Icon className={`h-4 w-4 ${ok && !warn ? "text-mint" : "text-ember"}`} aria-hidden="true" />
        {label}
      </div>
      <div className="mt-2 text-lg font-semibold">{value}</div>
    </div>
  );
}

function LastTagReadCard({ tagRead }: { tagRead?: RecordMap }) {
  const normalized = useMemo(() => (tagRead ? normalizeTagRead(tagRead) : null), [tagRead]);
  const parsed = getRecord(normalized?.parsedPayload);
  const data = getRecord(parsed?.data);
  const rawPayload = getRecord(normalized?.rawPayload);
  const rows = [
    { label: "Status", value: formatStatus(normalized?.status) },
    { label: "Source", value: formatSource(normalized?.sourceType) },
    { label: "Material", value: data?.materialType ?? rawPayload?.materialType },
    { label: "Brand", value: data?.brand ?? rawPayload?.brand },
    { label: "Product", value: data?.productName ?? rawPayload?.productName },
    { label: "Color", value: data?.color ?? rawPayload?.color, color: String(data?.color ?? rawPayload?.color ?? "") },
    { label: "Created", value: formatDate(normalized?.createdAt) }
  ];

  if (!normalized) return <JsonCard title="Last tag read" value={{ status: "No tag reads yet" }} />;

  return (
    <ReadableDataCard title="Last tag read">
      <SummaryGrid rows={rows} />
      {parsed ? <JsonBlock title="Parsed tag" value={parsed} /> : null}
      <details className="rounded-md border border-line bg-panel">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Full record JSON</summary>
        <JsonBlock value={normalized} embedded />
      </details>
    </ReadableDataCard>
  );
}

function LastSpoolCard({ spool }: { spool?: RecordMap }) {
  const normalized = useMemo(() => (spool ? normalizeSpool(spool) : null), [spool]);
  const parsedData = getRecord(normalized?.parsedData);
  const latestMapping = getRecord(normalized?.latestMapping);
  const settings = getRecord(latestMapping?.settings);
  const rows = [
    { label: "Spool key", value: normalized?.externalKey },
    { label: "Material", value: normalized?.materialType ?? parsedData?.materialType ?? settings?.filamentType },
    { label: "Brand", value: normalized?.brand ?? parsedData?.brand ?? settings?.brand },
    { label: "Product", value: normalized?.productName ?? parsedData?.productName ?? settings?.productName },
    { label: "Color", value: normalized?.color ?? parsedData?.color ?? settings?.color, color: String(normalized?.color ?? parsedData?.color ?? settings?.color ?? "") },
    { label: "Profile", value: settings?.bambuProfileId },
    { label: "Updated", value: formatDate(normalized?.updatedAt) }
  ];

  if (!normalized) return <JsonCard title="Last spool" value={{ status: "No spools yet" }} />;

  return (
    <ReadableDataCard title="Last spool">
      <SummaryGrid rows={rows} />
      {latestMapping ? <JsonBlock title="Latest mapped settings" value={latestMapping} /> : null}
      {parsedData ? <JsonBlock title="Parsed spool data" value={parsedData} /> : null}
      <details className="rounded-md border border-line bg-panel">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Full record JSON</summary>
        <JsonBlock value={normalized} embedded />
      </details>
    </ReadableDataCard>
  );
}

function ReadableDataCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-line bg-white shadow-soft">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function SummaryGrid({ rows }: { rows: Array<{ label: string; value: unknown; color?: string }> }) {
  const visibleRows = rows.filter((row) => hasDisplayValue(row.value));
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {visibleRows.map((row) => (
        <div key={row.label} className="min-w-0 rounded-md border border-line bg-panel px-3 py-2">
          <dt className="text-xs uppercase text-slate-500">{row.label}</dt>
          <dd className="mt-1 flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
            {isHexColor(row.color) ? (
              <span className="h-4 w-4 shrink-0 rounded-full border border-line" style={{ backgroundColor: row.color.slice(0, 7) }} />
            ) : null}
            <span className="min-w-0 break-words">{String(row.value)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function JsonCard({ title, value }: { title: string; value: unknown }) {
  const printable = useMemo(() => JSON.stringify(normalizeJsonStrings(value), null, 2), [value]);
  return (
    <section className="rounded-md border border-line bg-white shadow-soft">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <pre className="max-h-[420px] overflow-auto p-4 text-xs">{printable}</pre>
    </section>
  );
}

function JsonBlock({ title, value, embedded = false }: { title?: string; value: unknown; embedded?: boolean }) {
  const printable = useMemo(() => JSON.stringify(normalizeJsonStrings(value), null, 2), [value]);
  return (
    <div className={embedded ? "border-t border-line" : "rounded-md border border-line bg-panel"}>
      {title ? <div className="border-b border-line px-3 py-2 text-sm font-medium">{title}</div> : null}
      <pre className="max-h-[300px] overflow-auto p-3 text-xs">{printable}</pre>
    </div>
  );
}

function formatDate(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function formatSource(value: unknown): string {
  if (!value) return "";
  return String(value)
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatStatus(value: unknown): string {
  if (!value) return "";
  return formatSource(value);
}

function normalizeTagRead(tagRead: RecordMap): RecordMap {
  return {
    ...tagRead,
    rawPayload: normalizeJsonStrings(tagRead.rawPayload),
    parsedPayload: normalizeJsonStrings(tagRead.parsedPayload)
  };
}

function normalizeSpool(spool: RecordMap): RecordMap {
  return {
    ...spool,
    parsedData: normalizeJsonStrings(spool.parsedData),
    latestMapping: normalizeJsonStrings(spool.latestMapping)
  };
}

function normalizeJsonStrings(value: unknown): unknown {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return normalizeJsonStrings(JSON.parse(trimmed));
      } catch {
        return value;
      }
    }
    return value;
  }

  if (Array.isArray(value)) return value.map((item) => normalizeJsonStrings(item));

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as RecordMap).map(([key, item]) => [key, normalizeJsonStrings(item)])
    );
  }

  return value;
}

function getRecord(value: unknown): RecordMap | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as RecordMap) : undefined;
}

function hasDisplayValue(value: unknown): boolean {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function isHexColor(value?: string): value is string {
  return Boolean(value && /^#[0-9A-F]{6}([0-9A-F]{2})?$/i.test(value));
}
