import { MappingEditor } from "@/components/mapping-editor";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function MappingsPage() {
  const rules = await prisma.mappingRule.findMany({
    orderBy: [{ scope: "asc" }, { priority: "asc" }, { updatedAt: "desc" }]
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal text-ink">Mapping rules</h1>
        <p className="mt-1 text-sm text-slate-600">
          Add material, brand, or spool-specific overrides. Later matching rules override earlier defaults.
        </p>
      </div>
      <MappingEditor initialRules={rules} />
    </div>
  );
}
