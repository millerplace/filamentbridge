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

  it("applies enabled spool rules and ignores disabled rules", () => {
    const result = resolveFilamentSettings(
      parsedPla,
      { status: "skipped" },
      [
        {
          scope: "spool",
          matcher: "uid:test",
          priority: 50,
          enabled: false,
          settings: {
            maxVolumetricSpeed: 3,
            notes: ["disabled"]
          }
        },
        {
          scope: "spool",
          matcher: "test",
          priority: 60,
          enabled: true,
          settings: {
            bambuProfileId: "CUSTOM01",
            maxVolumetricSpeed: 9,
            notes: ["trusted spool override"]
          }
        }
      ]
    );

    expect(result.ok).toBe(true);
    expect(result.settings.bambuProfileId).toBe("CUSTOM01");
    expect(result.settings.maxVolumetricSpeed).toBe(9);
    expect(result.settings.notes).toEqual(["trusted spool override"]);
    expect(result.appliedRules).toEqual(["default:PLA", "spool:test"]);
  });

  it("reports validation errors for unsafe printer settings", () => {
    const result = resolveFilamentSettings(parsedPla, { status: "skipped" }, [], {
      nozzleTemperature: { min: 310, max: 305 },
      bedTemperature: { max: 130 },
      maxVolumetricSpeed: -1
    });

    expect(result.ok).toBe(false);
    expect(result.validationErrors).toEqual([
      "Nozzle minimum temperature is greater than maximum temperature.",
      "Nozzle temperature exceeds the P1S hotend limit of 300 C.",
      "Bed temperature exceeds conservative P1S limits.",
      "Max volumetric speed cannot be negative."
    ]);
  });
});
