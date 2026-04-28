import { prisma, fromJson, toJson } from "./db";
import { logger } from "./logger";
import type { EnrichmentResult, ParsedTagResult } from "./types";

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30;

export class TigerTagClient {
  constructor(
    private readonly baseUrl = process.env.TIGERTAG_API_BASE_URL ?? "https://api.tigertag.io",
    private readonly timeoutMs = 4000
  ) {}

  async enrich(parsed: ParsedTagResult): Promise<EnrichmentResult> {
    const productId = parsed.data.productId;
    const uid = parsed.data.uid;
    const materialId = parsed.data.materialId;

    if (!productId && !materialId) {
      return { status: "skipped", error: "No productId or materialId available for enrichment." };
    }

    const cacheKey = productId ? `product:${productId}:${uid ?? "no-uid"}` : `material:${materialId}`;
    const cached = await prisma.enrichedMaterial.findUnique({ where: { cacheKey } });
    if (cached && (!cached.expiresAt || cached.expiresAt.getTime() > Date.now())) {
      return {
        status: "cache_hit",
        cacheKey,
        sourceUrl: cached.sourceUrl ?? undefined,
        data: fromJson<Record<string, unknown>>(cached.data, {})
      };
    }

    const sourceUrl = this.buildUrl(productId, uid, materialId);
    if (!sourceUrl) {
      return { status: "skipped", cacheKey, error: "Could not build TigerTag API URL." };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      const response = await fetch(sourceUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) {
        if (cached) {
          return {
            status: "offline",
            cacheKey,
            sourceUrl,
            data: fromJson<Record<string, unknown>>(cached.data, {}),
            error: `TigerTag API returned ${response.status}; using stale cache.`
          };
        }
        return { status: "error", cacheKey, sourceUrl, error: `TigerTag API returned ${response.status}.` };
      }

      const data = (await response.json()) as Record<string, unknown>;
      await prisma.enrichedMaterial.upsert({
        where: { cacheKey },
        create: {
          cacheKey,
          productId,
          materialId,
          uid,
          sourceUrl,
          data: toJson(data),
          expiresAt: new Date(Date.now() + DEFAULT_CACHE_TTL_MS)
        },
        update: {
          productId,
          materialId,
          uid,
          sourceUrl,
          data: toJson(data),
          fetchedAt: new Date(),
          expiresAt: new Date(Date.now() + DEFAULT_CACHE_TTL_MS)
        }
      });
      return { status: "fetched", cacheKey, sourceUrl, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown TigerTag API error";
      logger.warn({ error: message, cacheKey }, "TigerTag enrichment failed");
      if (cached) {
        return {
          status: "offline",
          cacheKey,
          sourceUrl,
          data: fromJson<Record<string, unknown>>(cached.data, {}),
          error: `${message}; using stale cache.`
        };
      }
      return { status: "offline", cacheKey, sourceUrl, error: message };
    }
  }

  private buildUrl(productId?: string, uid?: string, materialId?: number): string | undefined {
    const base = this.baseUrl.replace(/\/+$/, "");
    if (productId) {
      const url = new URL(`${base}/product/filament/get`);
      url.searchParams.set("product_id", productId);
      if (uid) url.searchParams.set("uid", uid);
      return url.toString();
    }
    if (materialId) {
      const url = new URL(`${base}/material/filament/get`);
      url.searchParams.set("id", String(materialId));
      return url.toString();
    }
    return undefined;
  }
}
