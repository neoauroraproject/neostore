-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN "commissionOverride" BOOLEAN NOT NULL DEFAULT false;

-- Preserve stores that already had a custom fee rate (not the 10% default).
UPDATE "Workspace" SET "commissionOverride" = true WHERE "commissionRate" IS DISTINCT FROM 0.1;
