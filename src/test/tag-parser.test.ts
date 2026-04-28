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
});
