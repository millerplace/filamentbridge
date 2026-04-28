import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function makeIdempotent(sql) {
  return sql
    .replaceAll("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ")
    .replaceAll("CREATE UNIQUE INDEX ", "CREATE UNIQUE INDEX IF NOT EXISTS ")
    .replaceAll("CREATE INDEX ", "CREATE INDEX IF NOT EXISTS ");
}

function splitStatements(sql) {
  return sql
    .replace(/^--.*$/gm, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function applySchema() {
  const migrationSql = await readFile("prisma/migrations/20260427000000_init/migration.sql", "utf8");
  const statements = splitStatements(makeIdempotent(migrationSql));
  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
  }
}

async function seedDefaults() {
  await prisma.printer.upsert({
    where: { id: "default-printer" },
    create: {
      id: "default-printer",
      name: "Bambu P1S",
      port: Number(process.env.BAMBU_MQTT_PORT ?? 8883),
      username: process.env.BAMBU_MQTT_USERNAME ?? "bblp",
      dryRun: process.env.BAMBU_DRY_RUN !== "false",
      experimentalWrites: process.env.BAMBU_EXPERIMENTAL_WRITES === "true"
    },
    update: {}
  });
}

applySchema()
  .then(seedDefaults)
  .finally(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
