-- CreateTable
CREATE TABLE "Room" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Room_centerId_branchId_idx" ON "Room"("centerId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX "Room_centerId_id_key" ON "Room"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Room_branchId_name_key" ON "Room"("branchId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_centerId_name_key" ON "Branch"("centerId", "name");

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Defense in depth: capacity is validated by the DTO too.
ALTER TABLE "Room" ADD CONSTRAINT "Room_capacity_check" CHECK ("capacity" BETWEEN 1 AND 1000);
