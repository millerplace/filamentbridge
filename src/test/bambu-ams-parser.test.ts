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

  it("parses the Bambu virtual tray as an external spool target", () => {
    const result = parseBambuAmsReport({
      print: {
        ams: {
          vt_tray: {
            id: "254",
            tray_uuid: "EXTSPOOL01",
            tray_type: "PETG",
            tray_color: "112233",
            nozzle_temp_min: "230",
            nozzle_temp_max: "250"
          }
        }
      }
    });

    expect(result.ok).toBe(true);
    expect(result.scans).toHaveLength(1);
    expect(result.scans[0]).toMatchObject({
      source: "virtual_tray",
      amsId: 255,
      trayId: 254,
      occupied: true,
      trayUuid: "EXTSPOOL01",
      filamentType: "PETG",
      color: "#112233FF"
    });

    const payload = bambuAmsScanToStructuredPayload(result.scans[0]);
    expect(payload?.customFields).toMatchObject({
      sourceLabel: "Bambu external spool tray",
      amsSlotTarget: {
        amsId: 255,
        trayId: 254,
        externalSpool: true
      }
    });
  });

  it("rejects reports without AMS data and skips empty tray payloads", () => {
    const missing = parseBambuAmsReport({ print: {} });
    const [, emptyTray] = parseBambuAmsReport(sampleReport).scans;

    expect(missing.ok).toBe(false);
    expect(missing.scans).toEqual([]);
    expect(missing.warnings).toEqual(["Bambu report did not include print.ams data."]);
    expect(bambuAmsScanToStructuredPayload(emptyTray)).toBeNull();
  });

  it("falls back to AMS slot identity when Bambu reports placeholder zero IDs", () => {
    const result = parseBambuAmsReport({
      print: {
        ams: {
          ams: [
            {
              id: "0",
              tray: [
                {
                  id: "2",
                  tray_uuid: "00000000000000000000000000000000",
                  tag_uid: "0000000000000000",
                  tray_info_idx: "GFL99",
                  tray_type: "PLA",
                  tray_color: "161616FF"
                }
              ]
            }
          ]
        }
      }
    });

    expect(result.scans[0]).toMatchObject({
      amsId: 0,
      trayId: 2,
      trayUuid: undefined,
      tagUid: undefined,
      occupied: true
    });
    expect(bambuAmsScanToStructuredPayload(result.scans[0])?.uid).toBe("ams:0:tray:2");
  });
});
