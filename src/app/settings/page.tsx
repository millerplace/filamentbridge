import { SettingsForm } from "@/components/settings-form";
import { getDashboardSnapshot } from "@/lib/sync-orchestrator";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const snapshot = await getDashboardSnapshot();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal text-ink">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Store local printer connection details. FilamentBridge connects directly to the printer's LAN MQTT endpoint.
        </p>
      </div>
      <SettingsForm initialPrinter={snapshot.printer} />
    </div>
  );
}
