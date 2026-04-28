"use client";

import { useState } from "react";
import { Plus, Save } from "lucide-react";

type Rule = {
  id?: string;
  scope: string;
  matcher: string;
  priority: number;
  enabled: boolean;
  settingsJson: string;
  notes?: string | null;
};

const emptyRule: Rule = {
  scope: "brand",
  matcher: "",
  priority: 50,
  enabled: true,
  settingsJson: JSON.stringify(
    {
      nozzleTemperature: { min: 200, max: 230 },
      bedTemperature: { min: 55, max: 65 },
      maxVolumetricSpeed: 10,
      notes: ["Manual mapping override"]
    },
    null,
    2
  ),
  notes: ""
};

export function MappingEditor({ initialRules }: { initialRules: Rule[] }) {
  const [rules, setRules] = useState<Rule[]>(initialRules);
  const [draft, setDraft] = useState<Rule>(emptyRule);
  const [message, setMessage] = useState("");

  async function save(rule: Rule) {
    setMessage("");
    try {
      JSON.parse(rule.settingsJson);
      const response = await fetch("/api/mappings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(rule)
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Failed to save rule.");
      const saved = await response.json();
      setRules((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setMessage("Saved mapping rule.");
      if (!rule.id) setDraft(emptyRule);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save rule.");
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
      <section className="rounded-md border border-line bg-white shadow-soft">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">New rule</h2>
        </div>
        <RuleForm rule={draft} onChange={setDraft} onSave={() => save(draft)} saveLabel="Add rule" />
        {message ? <div className="border-t border-line px-4 py-3 text-sm text-cobalt">{message}</div> : null}
      </section>

      <section className="rounded-md border border-line bg-white shadow-soft">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">Existing rules</h2>
        </div>
        <div className="divide-y divide-line">
          {rules.map((rule) => (
            <EditableRule key={rule.id ?? `${rule.scope}-${rule.matcher}`} rule={rule} onSave={save} />
          ))}
        </div>
      </section>
    </div>
  );
}

function EditableRule({ rule, onSave }: { rule: Rule; onSave: (rule: Rule) => Promise<void> }) {
  const [draft, setDraft] = useState(rule);
  return <RuleForm rule={draft} onChange={setDraft} onSave={() => onSave(draft)} saveLabel="Save" compact />;
}

function RuleForm({
  rule,
  onChange,
  onSave,
  saveLabel,
  compact
}: {
  rule: Rule;
  onChange: (rule: Rule) => void;
  onSave: () => void;
  saveLabel: string;
  compact?: boolean;
}) {
  return (
    <div className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Scope</span>
          <select
            className="focus-ring w-full rounded-md border border-line bg-white px-3 py-2"
            value={rule.scope}
            onChange={(event) => onChange({ ...rule, scope: event.target.value })}
          >
            <option value="material">Material</option>
            <option value="brand">Brand</option>
            <option value="spool">Spool</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Matcher</span>
          <input
            className="focus-ring w-full rounded-md border border-line px-3 py-2"
            value={rule.matcher}
            onChange={(event) => onChange({ ...rule, matcher: event.target.value })}
            placeholder="PLA, eSUN, uid:..."
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Priority</span>
          <input
            className="focus-ring w-full rounded-md border border-line px-3 py-2"
            type="number"
            value={rule.priority}
            onChange={(event) => onChange({ ...rule, priority: Number(event.target.value) })}
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={rule.enabled}
          onChange={(event) => onChange({ ...rule, enabled: event.target.checked })}
        />
        Enabled
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Settings JSON</span>
        <textarea
          className={`focus-ring w-full resize-y rounded-md border border-line bg-slate-50 p-3 font-mono text-xs ${compact ? "min-h-[150px]" : "min-h-[220px]"}`}
          value={rule.settingsJson}
          onChange={(event) => onChange({ ...rule, settingsJson: event.target.value })}
          spellCheck={false}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Notes</span>
        <input
          className="focus-ring w-full rounded-md border border-line px-3 py-2"
          value={rule.notes ?? ""}
          onChange={(event) => onChange({ ...rule, notes: event.target.value })}
        />
      </label>
      <button
        className="focus-ring inline-flex items-center gap-2 rounded-md bg-cobalt px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        onClick={onSave}
        type="button"
        title={saveLabel}
      >
        {saveLabel === "Add rule" ? <Plus className="h-4 w-4" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
        {saveLabel}
      </button>
    </div>
  );
}
