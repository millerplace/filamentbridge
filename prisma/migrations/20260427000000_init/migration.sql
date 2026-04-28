-- CreateTable
CREATE TABLE "Printer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "ipAddress" TEXT,
    "serial" TEXT,
    "accessCode" TEXT,
    "port" INTEGER NOT NULL DEFAULT 8883,
    "username" TEXT NOT NULL DEFAULT 'bblp',
    "dryRun" BOOLEAN NOT NULL DEFAULT true,
    "experimentalWrites" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Spool" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "externalKey" TEXT NOT NULL,
    "uid" TEXT,
    "tagId" TEXT,
    "productId" TEXT,
    "materialId" INTEGER,
    "materialType" TEXT,
    "brand" TEXT,
    "productName" TEXT,
    "color" TEXT,
    "sku" TEXT,
    "ean" TEXT,
    "parsedData" TEXT NOT NULL,
    "latestMapping" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TagRead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceType" TEXT NOT NULL,
    "rawPayload" TEXT NOT NULL,
    "parsedPayload" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "spoolId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TagRead_spoolId_fkey" FOREIGN KEY ("spoolId") REFERENCES "Spool" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EnrichedMaterial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cacheKey" TEXT NOT NULL,
    "productId" TEXT,
    "materialId" INTEGER,
    "uid" TEXT,
    "data" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME
);

-- CreateTable
CREATE TABLE "MappingRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scope" TEXT NOT NULL,
    "matcher" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "settingsJson" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SyncEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "printerId" TEXT,
    "spoolId" TEXT,
    "tagReadId" TEXT,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requestPayload" TEXT,
    "responsePayload" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SyncEvent_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "Printer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "SyncEvent_spoolId_fkey" FOREIGN KEY ("spoolId") REFERENCES "Spool" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "SyncEvent_tagReadId_fkey" FOREIGN KEY ("tagReadId") REFERENCES "TagRead" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Spool_externalKey_key" ON "Spool"("externalKey");
CREATE INDEX "Spool_uid_idx" ON "Spool"("uid");
CREATE INDEX "Spool_tagId_idx" ON "Spool"("tagId");
CREATE INDEX "Spool_productId_idx" ON "Spool"("productId");
CREATE INDEX "Spool_materialType_idx" ON "Spool"("materialType");
CREATE INDEX "Spool_brand_idx" ON "Spool"("brand");
CREATE INDEX "TagRead_sourceType_idx" ON "TagRead"("sourceType");
CREATE INDEX "TagRead_createdAt_idx" ON "TagRead"("createdAt");
CREATE UNIQUE INDEX "EnrichedMaterial_cacheKey_key" ON "EnrichedMaterial"("cacheKey");
CREATE INDEX "EnrichedMaterial_productId_idx" ON "EnrichedMaterial"("productId");
CREATE INDEX "EnrichedMaterial_materialId_idx" ON "EnrichedMaterial"("materialId");
CREATE INDEX "MappingRule_scope_matcher_idx" ON "MappingRule"("scope", "matcher");
CREATE INDEX "MappingRule_enabled_idx" ON "MappingRule"("enabled");
CREATE INDEX "SyncEvent_mode_idx" ON "SyncEvent"("mode");
CREATE INDEX "SyncEvent_status_idx" ON "SyncEvent"("status");
CREATE INDEX "SyncEvent_createdAt_idx" ON "SyncEvent"("createdAt");
