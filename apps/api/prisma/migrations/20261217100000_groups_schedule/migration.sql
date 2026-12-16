-- CreateTable
CREATE TABLE "Group" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupSlot" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,

    CONSTRAINT "GroupSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Group_centerId_branchId_idx" ON "Group"("centerId", "branchId");

-- CreateIndex
CREATE INDEX "Group_centerId_teacherId_idx" ON "Group"("centerId", "teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "Group_centerId_id_key" ON "Group"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Group_branchId_name_key" ON "Group"("branchId", "name");

-- CreateIndex
CREATE INDEX "GroupSlot_centerId_weekday_idx" ON "GroupSlot"("centerId", "weekday");

-- CreateIndex
CREATE INDEX "GroupSlot_groupId_idx" ON "GroupSlot"("groupId");

-- CreateIndex
CREATE INDEX "Enrollment_centerId_studentId_idx" ON "Enrollment"("centerId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_groupId_studentId_key" ON "Enrollment"("groupId", "studentId");

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_centerId_teacherId_fkey" FOREIGN KEY ("centerId", "teacherId") REFERENCES "Membership"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupSlot" ADD CONSTRAINT "GroupSlot_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupSlot" ADD CONSTRAINT "GroupSlot_centerId_groupId_fkey" FOREIGN KEY ("centerId", "groupId") REFERENCES "Group"("centerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupSlot" ADD CONSTRAINT "GroupSlot_centerId_roomId_fkey" FOREIGN KEY ("centerId", "roomId") REFERENCES "Room"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_centerId_groupId_fkey" FOREIGN KEY ("centerId", "groupId") REFERENCES "Group"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Defence in depth (the API validates first): sane slots and sizes.
ALTER TABLE "GroupSlot" ADD CONSTRAINT "GroupSlot_time_check"
  CHECK ("weekday" BETWEEN 0 AND 6 AND "startMin" >= 0 AND "endMin" <= 1440 AND "startMin" < "endMin");
ALTER TABLE "Group" ADD CONSTRAINT "Group_capacity_check" CHECK ("capacity" BETWEEN 1 AND 1000);
