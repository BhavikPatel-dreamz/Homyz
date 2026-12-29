import { prisma } from "../lib/db/prisma";
import { cmsStaticPagePuckMigrationService } from "../services/cms-static-page-puck-migration.service";

const mode = process.argv.includes("--apply") ? "apply" : "dry_run";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required.");
  const target = new URL(databaseUrl);
  if (mode === "apply" && !(["localhost", "127.0.0.1", "::1"].includes(target.hostname) && target.port === "5439" && target.pathname === "/homyz_puck_task11")) {
    throw new Error("Refusing to write: CMS static-page migration apply is restricted to the isolated homyz_puck_task11 database.");
  }
  const actor = mode === "apply"
    ? await prisma.user.findUniqueOrThrow({ where: { email: "puck-task1-1-test-admin@example.test" }, select: { id: true } })
    : { id: "dry-run" };
  const report = await cmsStaticPagePuckMigrationService.run({ mode, actorId: actor.id });
  console.log(JSON.stringify(report, null, 2));
  if (report.failedCount) process.exitCode = 1;
}

main().finally(() => prisma.$disconnect());
