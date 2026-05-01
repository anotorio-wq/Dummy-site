-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "HttpMethod" AS ENUM ('GET', 'POST', 'PUT', 'PATCH', 'DELETE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable: ApiKey
CREATE TABLE IF NOT EXISTS "ApiKey" (
  "id"         TEXT NOT NULL,
  "name"       TEXT NOT NULL,
  "serviceId"  TEXT NOT NULL,
  "prefix"     TEXT NOT NULL,
  "hashedKey"  TEXT NOT NULL,
  "scopes"     TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "enabled"    BOOLEAN NOT NULL DEFAULT true,
  "revokedAt"  TIMESTAMP(3),
  "expiresAt"  TIMESTAMP(3),
  "lastUsedAt" TIMESTAMP(3),
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ApiEndpoint
CREATE TABLE IF NOT EXISTS "ApiEndpoint" (
  "id"          TEXT NOT NULL,
  "name"        TEXT NOT NULL,
  "description" TEXT,
  "method"      "HttpMethod" NOT NULL,
  "path"        TEXT NOT NULL,
  "scope"       TEXT NOT NULL DEFAULT 'all',
  "enabled"     BOOLEAN NOT NULL DEFAULT true,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ApiEndpoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ApiKey_prefix_key"    ON "ApiKey"("prefix");
CREATE UNIQUE INDEX IF NOT EXISTS "ApiKey_hashedKey_key" ON "ApiKey"("hashedKey");
CREATE INDEX IF NOT EXISTS "ApiKey_prefix_idx"           ON "ApiKey"("prefix");
CREATE INDEX IF NOT EXISTS "ApiKey_serviceId_idx"        ON "ApiKey"("serviceId");
CREATE INDEX IF NOT EXISTS "ApiKey_enabled_idx"          ON "ApiKey"("enabled");

CREATE UNIQUE INDEX IF NOT EXISTS "ApiEndpoint_method_path_key" ON "ApiEndpoint"("method", "path");
CREATE INDEX IF NOT EXISTS "ApiEndpoint_enabled_idx"            ON "ApiEndpoint"("enabled");
