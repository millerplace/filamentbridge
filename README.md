# FilamentBridge

FilamentBridge is a self-hosted local MVP for turning TigerTag-compatible spool/tag data into Bambu-facing filament settings for a Bambu Lab P1S. It is useful without direct printer writes: every ingest produces parsed data, optional TigerTag enrichment, mapped settings, a Bambu MQTT payload preview, and manual apply instructions.

## What works in this MVP

- Manual/mock tag input through the web UI.
- Local API ingest at `POST /api/tags/ingest`.
- TigerTag raw memory parsing for the documented NTAG213 pages 4-39 layout.
- Structured/manual JSON parsing for testing without NFC hardware.
- Optional TigerTag API enrichment with SQLite cache and offline fallback.
- Rules-based mapping by material, brand, and spool.
- Bambu P1S local MQTT abstraction with dry-run default.
- Bambu AMS MQTT pull for parsed tray RFID fields such as tray UUID, tag UID, material type, color, profile id, temperatures, remaining percent, and slot target.
- Exact outgoing Bambu payload preview for `ams_filament_setting`.
- SQLite persistence for printers, spools, tag reads, enrichment cache, mapping rules, sync/audit events, and app settings.
- Parser and mapping tests.

## Important Bambu limitation

Bambu filament slot writes are not treated as a stable public API. This project isolates that behavior in `src/lib/bambu-client.ts`.

The MVP defaults to dry-run mode. Experimental MQTT writes require:

- Printer IP address.
- Printer serial number.
- LAN access code.
- MQTT port `8883`.
- Username `bblp`.
- Dry-run disabled.
- Experimental writes enabled.

Public community references indicate that newer firmware may restrict filament-setting commands unless the printer is in LAN Only mode with Developer Mode enabled. If writes are unavailable, the bridge still ingests, parses, enriches, maps, previews, exports, and records manual application instructions.

The AMS pull path reads the printer's local MQTT report stream and requests a full status push. It ingests occupied AMS trays as `bambu_ams` tag reads and skips printer writes by default, even when experimental writes are enabled.

## Local setup

```powershell
copy .env.example .env
npm.cmd install
npx prisma migrate dev
npm.cmd run seed
npm.cmd run dev
```

Open `http://localhost:3000`.

## Docker Compose

```powershell
docker compose up --build
```

The app listens on `http://localhost:3000`. SQLite is stored in the `filamentbridge-data` Docker volume at `/app/data/filamentbridge.db`.

Note: Docker was not available on the implementation machine's PATH, so Compose files are included but may need verification after Docker Desktop or Docker Engine is installed.

## Environment

```env
DATABASE_URL="file:./dev.db"
TIGERTAG_API_BASE_URL="https://api.tigertag.io"
BAMBU_DRY_RUN="true"
BAMBU_EXPERIMENTAL_WRITES="false"
BAMBU_MQTT_PORT="8883"
BAMBU_MQTT_USERNAME="bblp"
```

## Sample payloads

Samples live in `samples/`:

- `samples/tigertag-memory.json` includes a TigerTag memory hex payload plus text hints.
- `samples/tigertag-structured.json` mirrors the richer TigerTag online shape.
- `samples/manual-spool.json` is a simple no-hardware manual spool.

API example:

```powershell
$body = Get-Content .\samples\manual-spool.json -Raw
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/tags/ingest -ContentType application/json -Body $body
```

Bambu AMS pull example:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/bambu/ams -ContentType application/json -Body "{}"
```

## TigerTag parsing assumptions

The raw memory parser expects 144 bytes representing pages 4 through 39:

- Bytes 0-3: TigerTag/version id, little-endian.
- Bytes 4-7: product id bytes.
- Bytes 8-11: material id, aspect ids.
- Bytes 12-15: type id, diameter id, brand id.
- Bytes 16-19: color as RRGGBBAA bytes.
- Bytes 20-23: weight value plus unit id.
- Bytes 24-27: nozzle min/max.
- Bytes 28-31: drying temp/time plus reserved bytes.
- Bytes 32-35: timestamp seconds since 2000-01-01 UTC.
- Bytes 48-79: metadata/custom bytes.
- Bytes 80-143: signature bytes.

Signature verification is not implemented in the MVP. The signature bytes are preserved for future validation.

## Mapping rules

Built-in defaults cover common material types. Database rules are JSON fragments that merge into the resolved filament settings after tag and enrichment values. They can target:

- `material`: exact normalized material match, for example `PLA`.
- `brand`: exact brand match, for example `eSUN`.
- `spool`: exact unique spool key, uid, tag id, product id, or SKU.

Higher priority numbers are applied later only when sorted after lower priority rules. Manual UI overrides are the final layer when used by future workflows.

Example settings JSON:

```json
{
  "bedTemperature": { "min": 55, "max": 65 },
  "maxVolumetricSpeed": 11,
  "warnings": ["Use a hardened nozzle for abrasive blends"]
}
```

## Tests

```powershell
npm.cmd test
npm.cmd run test:watch
npm.cmd run test:coverage
npm.cmd run typecheck
npm.cmd run check
```

Included tests:

- `src/test/tag-parser.test.ts`
- `src/test/mapping-engine.test.ts`
- `src/test/bambu-ams-parser.test.ts`
- `src/test/bambu-client.test.ts`
- `src/test/api-routes.test.ts`

Use `npm.cmd run check` as the quick iteration gate before changing behavior. It runs TypeScript checking and the unit suite. Use `npm.cmd run test:watch` while iterating on one module, and `npm.cmd run test:coverage` when deciding what to harden next.

The typecheck script uses `tsconfig.typecheck.json` so stale generated `.next` files do not make local unit-test iteration noisy. `next build` still performs Next's app-route/page validation as part of the production build.

## Architecture summary

- `src/lib/tag-parser.ts`: accepts structured JSON or TigerTag raw memory and emits normalized spool data.
- `src/lib/bambu-ams-parser.ts`: translates Bambu AMS MQTT tray reports into normalized structured spool input.
- `src/lib/tigertag-client.ts`: optional online enrichment with local SQLite cache.
- `src/lib/mapping-engine.ts`: deterministic rule-based conversion into Bambu-facing filament settings.
- `src/lib/bambu-client.ts`: dry-run-first Bambu MQTT abstraction, AMS report puller, and experimental payload sender.
- `src/lib/sync-orchestrator.ts`: end-to-end ingest, parse, enrich, map, sync/preview workflow.
- `src/app/api/*`: local HTTP API.
- `src/components/*`: browser UI for ingest, status, settings, and rule editing.

## Next extension points

- Add a direct external NFC reader source implementing `NfcTagSource`.
- Add TigerTag signature verification using the version public key.
- Add richer TigerTag reference-data lookup for material, brand, diameter, and unit labels.
- Add export buttons for Bambu Studio profile snippets.
- Add per-spool manual override UI.
- Add safer credential handling for the LAN access code.
