# Repository Guidelines

## Project Overview

FilamentBridge is a self-hosted local Next.js MVP that turns TigerTag-compatible spool/tag data into Bambu-facing filament settings for a Bambu Lab P1S. It remains useful without live printer writes: ingesting data should produce parsed spool data, optional enrichment, mapped filament settings, a Bambu MQTT payload preview, and manual apply instructions.

Success means preserving deterministic parsing/mapping, SQLite persistence integrity, dry-run-first printer safety, and truthful error reporting.

## Architecture & Data Flow

- Stack: Next.js App Router + React client components + TypeScript strict mode + Prisma/SQLite + MQTT.
- Primary flow: UI/API input -> `runTagSyncWorkflow` -> tag parsing -> optional TigerTag enrichment/cache -> mapping rules -> Bambu payload preview or sync -> persisted audit/sync event.
- AMS pull flow: `/api/bambu/ams` -> `BambuClient` MQTT report request -> `bambu-ams-parser` -> normalized `bambu_ams` tag reads -> same ingest/mapping path.
- Side-effect boundaries:
  - Pure/deterministic logic: `src/lib/tag-parser.ts`, `src/lib/bambu-ams-parser.ts`, `src/lib/mapping-engine.ts`.
  - Persistence: `src/lib/db.ts` and Prisma models in `prisma/schema.prisma`.
  - Printer/network operations: `src/lib/bambu-client.ts` and `src/lib/tigertag-client.ts`.
  - End-to-end orchestration: `src/lib/sync-orchestrator.ts`.
- Bambu writes are experimental and isolated in `src/lib/bambu-client.ts`; dry-run preview is the default product path, not an error path.

## Key Directories

- `src/app/` - Next.js App Router pages and API routes.
- `src/components/` - Client UI for ingest, status, settings, and mapping rules.
- `src/lib/` - Core parsing, mapping, orchestration, MQTT, Prisma, logging, and shared types.
- `src/test/` - Vitest tests for parsers, mapping, Bambu client/AMS parser, and API routes.
- `prisma/` - SQLite schema, migrations, seed script, and local development DB.
- `samples/` - Example manual, structured TigerTag, and raw memory payloads.
- `scripts/` - Local utility scripts such as database initialization.

## Development Commands

Use npm; `package-lock.json` is the lockfile.

```sh
npm install                    # install dependencies
npm run dev                    # Next dev server (--webpack)
npm run build                  # prisma generate + next build (--webpack)
npm start                      # serve production build
npm run typecheck              # tsc --noEmit via tsconfig.typecheck.json
npm test                       # vitest run
npm run test:watch             # vitest watch mode
npm run test:coverage          # v8 coverage report
npm run check                  # typecheck + tests
npx vitest run src/test/<name>.test.ts
npm run db:init                # initialize local SQLite DB
npm run prisma:generate
npm run prisma:migrate         # development migration
npm run prisma:deploy          # apply existing migrations
npm run seed                   # tsx prisma/seed.ts
docker compose up --build      # documented local container path
```

No lint script is currently configured.

## Code Conventions & Common Patterns

- Keep TypeScript strict and explicit. Avoid `any` and silent fallbacks for invalid external input.
- Use `@/*` imports from app, component, and API code; match nearby relative imports inside `src/lib/`.
- API routes that touch Prisma, MQTT, or live data should use:
  - `export const runtime = "nodejs"`
  - `export const dynamic = "force-dynamic"`
- Validate request bodies through `src/lib/api-validation.ts` helpers (`readJsonBody`, `parseTagIngestRequest`, `parseSchema`, `responseForError`) and return truthful `{ ok: false, error, details? }` failures.
- Client components use `"use client"`, local React state, internal `fetch` calls, Tailwind utility classes, and accessible controls (`title`, labels, focus styles).
- Keep parsing and mapping deterministic and unit-testable. Do not introduce network, DB, or printer side effects into parser/mapper modules.
- Store JSON payload fields consistently with `toJson`/`fromJson` in `src/lib/db.ts`; update Prisma schema, migrations, callers, and tests together for data-shape changes.
- Use `src/lib/logger.ts` for logging. Never log printer LAN access codes, credentials, private printer details, raw secrets, or personal data.
- Preserve dry-run defaults. Do not enable `BAMBU_EXPERIMENTAL_WRITES`, disable dry-run, or trigger live MQTT writes without explicit user approval.

## Important Files

- `README.md` - setup, environment, examples, limitations, architecture summary.
- `package.json` - npm scripts, framework/library versions, dependency policy surface.
- `next.config.mjs` - Next config; keeps Prisma and MQTT in `serverExternalPackages`.
- `vitest.config.mts` - Node Vitest config, `src/test/**/*.test.ts`, v8 coverage for `src/lib/**`.
- `tsconfig.json` / `tsconfig.typecheck.json` - strict TS config, `@/*` alias, typecheck excludes `.next` and `coverage`.
- `prisma/schema.prisma` - models for printers, spools, tag reads, enrichment cache, mapping rules, sync events, and settings.
- `src/lib/sync-orchestrator.ts` - ingest/sync/dashboard orchestration.
- `src/lib/tag-parser.ts` - manual/structured/TigerTag raw memory parsing.
- `src/lib/bambu-ams-parser.ts` - Bambu AMS tray report parsing.
- `src/lib/mapping-engine.ts` - rule-based conversion to Bambu-facing filament settings.
- `src/lib/bambu-client.ts` - dry-run-first Bambu MQTT preview/write boundary.
- `src/app/api/*/route.ts` - local HTTP API surface.

## Runtime/Tooling Preferences

- Runtime target is Node/Next.js, not Bun. Use npm commands and preserve `package-lock.json` unless dependency changes are explicitly required.
- Development and production builds intentionally pass `--webpack`; do not switch to Turbopack casually.
- Prisma uses SQLite via `DATABASE_URL`; local DB files such as `prisma/dev.db` are development artifacts.
- Do not edit generated/local artifacts unless the task explicitly requires it: `.next/`, `coverage/`, `node_modules/`, `*.tsbuildinfo`, Prisma generated client output, or local SQLite DB files.
- Treat MQTT printer operations, TigerTag API calls, Docker Compose, migrations, and DB writes as side-effecting. Prefer read-only inspection and dry-run paths unless the task requires more.
- Before editing, check `git status --short` and avoid overwriting unrelated user changes.

## Testing & QA

- Test framework: Vitest in a Node environment.
- Test files live under `src/test/**/*.test.ts`.
- Existing coverage focuses on `src/lib/**/*.ts` except DB/logger/types.
- Parser and mapping tests use static fixtures and should be updated when tag formats, normalization, mapping precedence, or settings output change.
- API/orchestration tests use mocks (`vi.mock`, `vi.mocked`) for Prisma, network clients, and orchestrator boundaries; keep mocked behavior aligned with real interfaces.
- Run the smallest useful validation for the change:
  - Parser/mapping changes: targeted `npx vitest run src/test/tag-parser.test.ts` or `src/test/mapping-engine.test.ts`.
  - API route changes: `npx vitest run src/test/api-routes.test.ts` plus `npm run typecheck`.
  - Shared types/orchestration/build config: `npm run check`; add `npm run build` for Next route/page/build behavior.
- Do not weaken tests, suppress failures, or fake printer success to make checks pass.
