import { IngestPanel } from "@/components/ingest-panel";
import { StatusPanel } from "@/components/status-panel";
import { getDashboardSnapshot } from "@/lib/sync-orchestrator";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const snapshot = await getDashboardSnapshot();

  return (
    <div className="space-y-5">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal text-ink">Local filament bridge</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Ingest TigerTag-compatible payloads, resolve filament settings, and preview or dry-run Bambu P1S slot updates.
          </p>
        </div>
        <div className="rounded-md border border-line bg-white px-3 py-2 text-sm">
          <span className="font-medium">Mode:</span>{" "}
          {snapshot.printer.dryRun || !snapshot.printer.experimentalWrites ? "Dry-run / preview" : "Experimental MQTT writes enabled"}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
        <IngestPanel />
        <StatusPanel initialSnapshot={snapshot} />
      </div>
    </div>
  );
}
