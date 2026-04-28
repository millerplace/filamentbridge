import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.printer.upsert({
    where: { id: "default-printer" },
    create: {
      id: "default-printer",
      name: "Bambu P1S",
      dryRun: process.env.BAMBU_DRY_RUN !== "false",
      experimentalWrites: process.env.BAMBU_EXPERIMENTAL_WRITES === "true"
    },
    update: {}
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
