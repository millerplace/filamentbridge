import { describe, expect, it } from "vitest";
import { bambuAmsScanToStructuredPayload, parseBambuAmsReport } from "@/lib/bambu-ams-parser";
import { resolveFilamentSettings } from "@/lib/mapping-engine";
import { parseTagPayload } from "@/lib/tag-parser";

const sampleReport = {
  print: {
    ams: {
      ams: [
        {
          id: "0",
          tray: [
            {
              id: "0",
              tray_uuid: "A1B2C3D4E5F6",
              tag_uid: "04AABBCCDDEE1122",
              tray_info_idx: "GFL99",
              tray_type: "PLA",
              tray_sub_brands: "PLA Basic",
              tray_color: "336699FF",
              nozzle_temp_min: "190",
              nozzle_temp_max: "220",
              remain: "87",
              tray_weight: "1000"
            },
            {
              id: "1",
              tray_type: "",
              tray_color: "00000000"
            }
          ]
        }
      ]
    }
  }
};

describe("parseBambuAmsReport", () => {
  it("extracts occupied AMS RFID tray data from Bambu MQTT reports", () => {
    const result = parseBambuAmsReport(sampleReport);

    expect(result.ok).toBe(true);
    expect(result.scans).toHaveLength(2);
    expect(result.scans[0]).toMatchObject({
      source: "ams",
      amsId: 0,
      trayId: 0,
      occupied: true,
      trayUuid: "A1B2C3D4E5F6",
      tagUid: "04AABBCCDDEE1122",
      trayInfoIdx: "GFL99",
      filamentType: "PLA",
      productName: "PLA Basic",
      color: "#336699FF",
      nozzleTemperature: { min: 190, max: 220 },
      remainingPercent: 87,
      weightGrams: 1000
    });
    expect(result.scans[1]).toMatchObject({
      amsId: 0,
      trayId: 1,
      occupied: false
    });
  });

  it("converts Bambu tray scans into the existing structured tag pipeline shape", () => {
    const [scan] = parseBambuAmsReport(sampleReport).scans;
    const payload = bambuAmsScanToStructuredPayload(scan);
    const parsed = parseTagPayload(payload);
    const mapping = resolveFilamentSettings(parsed, { status: "skipped" });

    expect(payload).toMatchObject({
      uid: "A1B2C3D4E5F6",
      tagId: "04AABBCCDDEE1122",
      materialType: "PLA",
      color: "#336699FF",
      customFields: {
        source: "bambu_ams",
        trayUuid: "A1B2C3D4E5F6",
        tagUid: "04AABBCCDDEE1122",
        trayInfoIdx: "GFL99",
        bambuID: "GFL99",
        amsSlotTarget: {
          amsId: 0,
          trayId: 0,
          externalSpool: false
        }
      }
    });
    expect(parsed.ok).toBe(true);
    expect(parsed.uniqueKey).toBe("uid:A1B2C3D4E5F6");
    expect(mapping.settings.filamentType).toBe("PLA");
    expect(mapping.settings.bambuProfileId).toBe("GFL99");
    expect(mapping.settings.amsSlotTarget).toEqual({ amsId: 0, trayId: 0, externalSpool: false });
  });
});
