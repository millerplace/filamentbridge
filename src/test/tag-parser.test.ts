import { describe, expect, it } from "vitest";
import { parseTagPayload } from "@/lib/tag-parser";

function sampleTigerTagMemoryHex() {
  const bytes = Buffer.alloc(144);
  bytes.writeUInt32LE(0x6c223431, 0);
  Buffer.from([0x12, 0x34, 0x56, 0x78]).copy(bytes, 4);
  bytes.writeUInt16LE(0x1665, 8);
  bytes[10] = 21;
  bytes[11] = 0;
  bytes[12] = 142;
  bytes[13] = 56;
  bytes.writeUInt16LE(1120, 14);
  Buffer.from([0x54, 0x1d, 0x09, 0xff]).copy(bytes, 16);
  bytes[20] = 0xe8;
  bytes[21] = 0x03;
  bytes[22] = 0;
  bytes[23] = 1;
  bytes.writeUInt16LE(240, 24);
  bytes.writeUInt16LE(280, 26);
  bytes[28] = 70;
  bytes[29] = 8;
  bytes.writeUInt32LE(798336000, 32);
  return bytes.toString("hex").toUpperCase();
}

describe("parseTagPayload", () => {
  it("parses TigerTag memory payloads into structured spool data", () => {
    const result = parseTagPayload({
      uid: "04AABBCCDDEE1122",
      memoryHex: sampleTigerTagMemoryHex(),
      materialType: "ABS",
      brand: "R3D",
      productName: "Coffee Color ABS"
    });

    expect(result.ok).toBe(true);
    expect(result.format).toBe("tigertag_memory");
    expect(result.data.uid).toBe("04AABBCCDDEE1122");
    expect(result.data.tagId).toBe("6C223431");
    expect(result.data.productId).toBe("12345678");
    expect(result.data.materialId).toBe(5733);
    expect(result.data.brandId).toBe(1120);
    expect(result.data.color).toBe("#541D09FF");
    expect(result.data.nozzleTemperature).toEqual({ min: 240, max: 280 });
    expect(result.data.drying).toEqual({ temperatureC: 70, timeHours: 8 });
    expect(result.data.weight).toEqual({ value: 1000, unitId: 1, unit: "g" });
  });

  it("parses explicit base64 TigerTag memory payloads", () => {
    const result = parseTagPayload({
      memoryBase64: Buffer.from(sampleTigerTagMemoryHex(), "hex").toString("base64"),
      materialType: "ABS"
    });

    expect(result.ok).toBe(true);
    expect(result.format).toBe("tigertag_memory");
    expect(result.data.productId).toBe("12345678");
  });

  it("normalizes structured JSON payloads from strings", () => {
    const result = parseTagPayload(
      JSON.stringify({
        uid: " spool-001 ",
        product_id: "ab-cd-1234",
        material: "PLA Basic",
        brand: "Bambu Lab",
        name: "Matte blue",
        color: "336699",
        nozzle_temp_min: "190",
        nozzle_temp_max: "220",
        metadata: {
          bambuID: "GFL99"
        }
      })
    );

    expect(result.ok).toBe(true);
    expect(result.format).toBe("structured_json");
    expect(result.uniqueKey).toBe("uid:spool-001");
    expect(result.data.productId).toBe("ABCD1234");
    expect(result.data.materialType).toBe("PLA");
    expect(result.data.color).toBe("#336699FF");
    expect(result.data.nozzleTemperature).toEqual({ min: 190, max: 220 });
    expect(result.data.printerProfileRefs).toEqual({ bambu: "GFL99" });
  });

  it("rejects truncated TigerTag memory instead of padding it", () => {
    const result = parseTagPayload({
      memoryHex: "00".repeat(16)
    });

    expect(result.ok).toBe(false);
    expect(result.format).toBe("unknown");
    expect(result.error).toContain("at least 144 bytes");
  });

  it("rejects malformed explicit memory fields", () => {
    const result = parseTagPayload({
      memoryHex: "123XYZ"
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("hexadecimal");
  });

  it("does not treat arbitrary text strings as memory data", () => {
    const result = parseTagPayload("not a tag payload");

    expect(result.ok).toBe(false);
    expect(result.format).toBe("unknown");
    expect(result.error).toBe("Unsupported tag payload");
  });

  it("returns an unknown parse result for unsupported payloads", () => {
    const result = parseTagPayload(42);

    expect(result.ok).toBe(false);
    expect(result.format).toBe("unknown");
    expect(result.error).toBe("Unsupported tag payload");
    expect(result.warnings).toContain("Payload was not recognized as JSON or TigerTag memory data.");
  });
});
