-- AlterTable
ALTER TABLE "Center" ADD COLUMN     "studentSeq" INTEGER NOT NULL DEFAULT 1000;

-- CreateTable
CREATE TABLE "Student" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "code" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "nameSearch" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "phone" TEXT,
    "school" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentById" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Guardian" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentGuardian" (
    "centerId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "guardianId" UUID NOT NULL,
    "relation" TEXT NOT NULL,
    "primary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentGuardian_pkey" PRIMARY KEY ("studentId","guardianId")
);

-- CreateIndex
CREATE INDEX "Student_centerId_branchId_idx" ON "Student"("centerId", "branchId");

-- CreateIndex
CREATE INDEX "Student_centerId_nameSearch_idx" ON "Student"("centerId", "nameSearch");

-- CreateIndex
CREATE UNIQUE INDEX "Student_centerId_id_key" ON "Student"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Student_centerId_code_key" ON "Student"("centerId", "code");

-- CreateIndex
CREATE INDEX "Guardian_centerId_idx" ON "Guardian"("centerId");

-- CreateIndex
CREATE UNIQUE INDEX "Guardian_centerId_id_key" ON "Guardian"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Guardian_centerId_phone_key" ON "Guardian"("centerId", "phone");

-- CreateIndex
CREATE INDEX "StudentGuardian_centerId_guardianId_idx" ON "StudentGuardian"("centerId", "guardianId");

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guardian" ADD CONSTRAINT "Guardian_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guardian" ADD CONSTRAINT "Guardian_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGuardian" ADD CONSTRAINT "StudentGuardian_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGuardian" ADD CONSTRAINT "StudentGuardian_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGuardian" ADD CONSTRAINT "StudentGuardian_centerId_guardianId_fkey" FOREIGN KEY ("centerId", "guardianId") REFERENCES "Guardian"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

