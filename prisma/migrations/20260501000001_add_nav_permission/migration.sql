-- CreateTable
CREATE TABLE "NavPermission" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "route" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "NavPermission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NavPermission_role_route_key" ON "NavPermission"("role", "route");

-- CreateIndex
CREATE INDEX "NavPermission_role_idx" ON "NavPermission"("role");
