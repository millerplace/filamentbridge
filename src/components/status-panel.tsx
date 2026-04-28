"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, RefreshCw, TriangleAlert } from "lucide-react";

type Snapshot = {
  printer: Record<string, unknown>;
  tagReads: Array<Record<string, unknown>>;
  spools: Array<Record<string, unknown>>;
  syncEvents: Array<Record<string, unknown>>;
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
        body: JSON.stringify({ syncToPrinter: false })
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
          <StatusTile label="Printer" ok={printerReady} value={printerReady ? "Configured" : "Needs settings"} />
          <StatusTile label="Write mode" ok={dryRun} value={dryRun ? "Dry-run" : "Experimental live"} warn={!dryRun} />
          <StatusTile label="Last workflow" ok={lastTag?.status === "complete"} value={String(lastTag?.status ?? "No tag reads")} />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        {amsPull ? <JsonCard title="Last AMS pull" value={amsPull} /> : null}
        <JsonCard title="Last tag read" value={lastTag ?? { status: "No tag reads yet" }} />
        <JsonCard title="Last spool" value={lastSpool ?? { status: "No spools yet" }} />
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

function JsonCard({ title, value }: { title: string; value: unknown }) {
  const printable = useMemo(() => JSON.stringify(value, null, 2), [value]);
  return (
    <section className="rounded-md border border-line bg-white shadow-soft">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <pre className="max-h-[420px] overflow-auto p-4 text-xs">{printable}</pre>
    </section>
  );
}

function formatDate(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}
