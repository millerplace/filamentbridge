import { describe, expect, it } from "vitest";
import { resolveFilamentSettings } from "@/lib/mapping-engine";
import type { ParsedTagResult } from "@/lib/types";

const parsedPla: ParsedTagResult = {
  ok: true,
  format: "structured_json",
  raw: {},
  uniqueKey: "uid:test",
  warnings: [],
  data: {
    uid: "test",
    materialType: "PLA",
    brand: "eSUN",
    productName: "PLA+",
    color: "#336699FF",
    nozzleTemperature: { min: 200, max: 225 },
    customFields: {}
  }
};

describe("resolveFilamentSettings", () => {
  it("applies material defaults, then brand rules, then manual overrides", () => {
    const result = resolveFilamentSettings(
      parsedPla,
      { status: "skipped" },
      [
        {
          scope: "brand",
          matcher: "eSUN",
          priority: 20,
          enabled: true,
          settings: {
            bedTemperature: { min: 55, max: 65 },
            maxVolumetricSpeed: 14,
            notes: ["eSUN brand override"]
          }
        }
      ],
      {
        nozzleTemperature: { max: 215 },
        maxVolumetricSpeed: 11
      }
    );

    expect(result.ok).toBe(true);
    expect(result.settings.filamentType).toBe("PLA");
    expect(result.settings.nozzleTemperature).toEqual({ min: 200, max: 215 });
    expect(result.settings.bedTemperature).toEqual({ min: 55, max: 65 });
    expect(result.settings.maxVolumetricSpeed).toBe(11);
    expect(result.appliedRules).toEqual(["default:PLA", "brand:eSUN", "manual:overrides"]);
  });
});
