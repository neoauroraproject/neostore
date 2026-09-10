-- AlterTable AuditLog
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "actorType" TEXT NOT NULL DEFAULT 'user';
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "workspaceId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "before" JSONB;
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "after" JSONB;
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "userAgent" TEXT;
CREATE INDEX IF NOT EXISTS "AuditLog_workspaceId_createdAt_idx" ON "AuditLog"("workspaceId", "createdAt");

-- AlterTable StoreProfile locales
ALTER TABLE "StoreProfile" ADD COLUMN IF NOT EXISTS "defaultLocale" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "StoreProfile" ADD COLUMN IF NOT EXISTS "storefrontLocales" JSONB NOT NULL DEFAULT '["en"]';
ALTER TABLE "StoreProfile" ADD COLUMN IF NOT EXISTS "telegramLocale" TEXT NOT NULL DEFAULT 'en';

-- CreateEnum DomainStatus
DO $$ BEGIN
  CREATE TYPE "DomainStatus" AS ENUM ('pending', 'verifying', 'active', 'failed', 'disabled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable StoreDomain
CREATE TABLE IF NOT EXISTS "StoreDomain" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  "status" "DomainStatus" NOT NULL DEFAULT 'pending',
  "verificationToken" TEXT NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StoreDomain_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StoreDomain_hostname_key" ON "StoreDomain"("hostname");
CREATE INDEX IF NOT EXISTS "StoreDomain_workspaceId_status_idx" ON "StoreDomain"("workspaceId", "status");

DO $$ BEGIN
  ALTER TABLE "StoreDomain" ADD CONSTRAINT "StoreDomain_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
