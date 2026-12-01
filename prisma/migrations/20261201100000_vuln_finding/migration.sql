-- ช่องโหว่ที่ตัวตรวจอัตโนมัติเจอ (src/lib/vulnScan.ts)
CREATE TABLE "VulnFinding" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "pkg" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "advisoryId" TEXT NOT NULL,
    "aliases" TEXT[],
    "severity" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "fixedIn" TEXT,
    "url" TEXT,
    "via" TEXT[],
    "direct" BOOLEAN NOT NULL DEFAULT false,
    "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "ackBy" TEXT,
    "ackAt" TIMESTAMP(3),
    "ackNote" TEXT,

    CONSTRAINT "VulnFinding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VulnFinding_key_key" ON "VulnFinding"("key");
CREATE INDEX "VulnFinding_resolvedAt_severity_idx" ON "VulnFinding"("resolvedAt", "severity");
