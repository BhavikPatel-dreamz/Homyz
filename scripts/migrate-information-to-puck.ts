import { prisma } from "../lib/db/prisma";
import { informationPuckMigrationService } from "../services/information-puck-migration.service";

const modeArg = process.argv[2] || "--dry-run";
const dbUrl = process.env.DATABASE_URL || "";

async function main() {
  if (!dbUrl) throw new Error("DATABASE_URL is required.");
  const target = new URL(dbUrl);
  if (!["--dry-run", "--verify"].includes(modeArg) && !(
    ["localhost", "127.0.0.1", "::1"].includes(target.hostname)
    && target.port === "5439"
    && target.pathname === "/homyz_puck_task11"
  )) {
    throw new Error("Refusing to write outside the disposable homyz_puck_task11 database. Production application requires a separately approved operator procedure.");
  }

  const admin = await prisma.user.findFirstOrThrow({
    where: { role: "ADMIN", status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true },
  });

  if (modeArg === "--verify") {
    console.log(JSON.stringify(await informationPuckMigrationService.verify(), null, 2));
    return;
  }
  if (modeArg === "--rollback") {
    console.log(JSON.stringify(await informationPuckMigrationService.rollbackUntouched(), null, 2));
    return;
  }
  const mode = modeArg === "--apply" ? "apply" : "dry_run";
  const report = await informationPuckMigrationService.run({ mode, actorId: admin.id });
  const summary = {
    mode: report.mode,
    totalDocuments: report.totalDocuments,
    sourceDocuments: report.sourceDocuments,
    migratedCount: report.migratedCount,
    skippedExistingCount: report.skippedExistingCount,
    failedCount: report.failedCount,
    unsupportedTypes: report.unsupportedTypes,
    byKind: report.byKind,
    durationMs: report.durationMs,
    failures: report.items.filter((i) => i.outcome === "failed"),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (report.failedCount || report.unsupportedTypes.length) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error("Migration CLI failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

