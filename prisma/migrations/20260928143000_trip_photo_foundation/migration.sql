-- TripPhoto predates the Prisma migration history, but the following
-- 20260928150000_guest_dashboard_indexes migration indexes this table.
-- Keep this additive and idempotent so databases created before the migration
-- history was complete can record the missing foundation safely.
CREATE TABLE IF NOT EXISTS "TripPhoto" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "location" TEXT,
    "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripPhoto_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TripPhoto_createdAt_idx" ON "TripPhoto"("createdAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'TripPhoto_userId_fkey'
          AND conrelid = '"TripPhoto"'::regclass
    ) THEN
        ALTER TABLE "TripPhoto"
            ADD CONSTRAINT "TripPhoto_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
