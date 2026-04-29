"use client";

import { useState } from "react";
import { RefreshCw, Save } from "lucide-react";

type Printer = {
  id?: string;
  name?: string;
  ipAddress?: string | null;
  serial?: string | null;
  port?: number;
  username?: string;
  dryRun?: boolean;
  experimentalWrites?: boolean;
  accessCodeConfigured?: boolean;
};

export function SettingsForm({ initialPrinter }: { initialPrinter: Printer }) {
  const [printer, setPrinter] = useState({
    ...initialPrinter,
    accessCode: ""
  });
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<unknown>(null);

  async function save() {
    setMessage("");
    const body = {
      ...printer,
      accessCode: printer.accessCode || undefined
    };
    const response = await fetch("/api/printers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const saved = await response.json();
    setPrinter({ ...saved, accessCode: "" });
    setMessage("Settings saved.");
  }

  async function checkStatus() {
    const response = await fetch("/api/printers", { cache: "no-store" });
    setStatus(await response.json());
  }

  return (
    <section className="max-w-3xl rounded-md border border-line bg-white shadow-soft">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">Bambu P1S connection</h2>
      </div>
      <div className="space-y-4 p-4">
        <div className="rounded-md border border-line bg-panel p-3 text-sm text-slate-700">
          FilamentBridge connects from this app server directly to the printer's local MQTT endpoint. The Bambu printer is the MQTT server; no separate broker is required.
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={printer.name ?? ""} onChange={(value) => setPrinter({ ...printer, name: value })} />
          <TextField label="Printer IP" value={printer.ipAddress ?? ""} onChange={(value) => setPrinter({ ...printer, ipAddress: value })} />
          <TextField label="Serial" value={printer.serial ?? ""} onChange={(value) => setPrinter({ ...printer, serial: value })} />
          <TextField label="Printer MQTT username" value={printer.username ?? "bblp"} onChange={(value) => setPrinter({ ...printer, username: value })} />
          <TextField label="Printer MQTT port" value={String(printer.port ?? 8883)} onChange={(value) => setPrinter({ ...printer, port: Number(value) })} />
          <TextField
            label={printer.accessCodeConfigured ? "Bambu LAN access code replacement" : "Bambu LAN access code"}
            value={printer.accessCode}
            onChange={(value) => setPrinter({ ...printer, accessCode: value })}
            type="password"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(printer.dryRun)}
              onChange={(event) => setPrinter({ ...printer, dryRun: event.target.checked })}
            />
            Dry-run mode
          </label>
          <label className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(printer.experimentalWrites)}
              onChange={(event) => setPrinter({ ...printer, experimentalWrites: event.target.checked })}
            />
            Enable experimental MQTT writes
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-md bg-cobalt px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            onClick={save}
            type="button"
            title="Save printer settings"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Save settings
          </button>
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm hover:bg-panel"
            onClick={checkStatus}
            type="button"
            title="Check MQTT connection"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Check connection
          </button>
        </div>

        {message ? <div className="rounded-md border border-line bg-panel p-3 text-sm text-cobalt">{message}</div> : null}
        {status ? (
          <ConnectionStatus value={status} />
        ) : null}
      </div>
    </section>
  );
}

function ConnectionStatus({ value }: { value: unknown }) {
  const status = getRecord(getRecord(value)?.status);
  const printer = getRecord(getRecord(value)?.printer);
  const ok = Boolean(status?.ok);
  const diagnostics = Array.isArray(status?.diagnostics) ? status.diagnostics : [];
  return (
    <div className="rounded-md border border-line bg-panel p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Connection status</span>
        <span className={`rounded-md px-2 py-1 text-xs font-medium ${ok ? "bg-emerald-50 text-mint" : "bg-amber-50 text-ember"}`}>
          {String(status?.status ?? "unknown")}
        </span>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <SummaryItem label="Printer" value={printer?.name} />
        <SummaryItem label="Address" value={printer?.ipAddress} />
        <SummaryItem label="Serial" value={printer?.serial} />
        <SummaryItem label="Port" value={printer?.port} />
        <SummaryItem label="Access code" value={printer?.accessCodeConfigured ? "Configured" : "Missing"} />
        <SummaryItem label="Error" value={status?.error} />
      </dl>
      {diagnostics.length ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {diagnostics.map((item) => (
            <li key={String(item)}>{String(item)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: unknown }) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase text-slate-500">{label}</dt>
      <dd className="mt-1 break-words font-medium text-ink">{String(value)}</dd>
    </div>
  );
}

function getRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function TextField({
  label,
  value,
  onChange,
  type = "text"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <input
        className="focus-ring w-full rounded-md border border-line px-3 py-2"
        value={value}
        type={type}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
