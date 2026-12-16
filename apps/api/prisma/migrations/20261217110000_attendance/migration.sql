-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Center" ADD COLUMN     "absenceNoticeDelayMin" INTEGER NOT NULL DEFAULT 15;

-- CreateTable
CREATE TABLE "ClassSession" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,
    "roomId" UUID NOT NULL,
    "takenById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "guest" BOOLEAN NOT NULL DEFAULT false,
    "markedById" UUID NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "studentId" UUID NOT NULL,
    "guardianId" UUID,
    "attendanceId" UUID,
    "channel" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sendAfter" TIMESTAMP(3) NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClassSession_centerId_date_idx" ON "ClassSession"("centerId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ClassSession_centerId_id_key" ON "ClassSession"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ClassSession_groupId_date_startMin_key" ON "ClassSession"("groupId", "date", "startMin");

-- CreateIndex
CREATE INDEX "Attendance_centerId_studentId_idx" ON "Attendance"("centerId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_centerId_id_key" ON "Attendance"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_sessionId_studentId_key" ON "Attendance"("sessionId", "studentId");

-- CreateIndex
CREATE INDEX "Notification_centerId_status_sendAfter_idx" ON "Notification"("centerId", "status", "sendAfter");

-- CreateIndex
CREATE INDEX "Notification_centerId_studentId_idx" ON "Notification"("centerId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_attendanceId_kind_key" ON "Notification"("attendanceId", "kind");

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_centerId_groupId_fkey" FOREIGN KEY ("centerId", "groupId") REFERENCES "Group"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_centerId_roomId_fkey" FOREIGN KEY ("centerId", "roomId") REFERENCES "Room"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_centerId_sessionId_fkey" FOREIGN KEY ("centerId", "sessionId") REFERENCES "ClassSession"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_centerId_guardianId_fkey" FOREIGN KEY ("centerId", "guardianId") REFERENCES "Guardian"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_centerId_attendanceId_fkey" FOREIGN KEY ("centerId", "attendanceId") REFERENCES "Attendance"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written checks (not expressible in Prisma schema).
ALTER TABLE "Center" ADD CONSTRAINT "Center_absence_delay_check" CHECK ("absenceNoticeDelayMin" BETWEEN 0 AND 240);
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_time_check" CHECK ("startMin" >= 0 AND "endMin" <= 1440 AND "startMin" < "endMin");
-- A guest is only ever recorded as attending.
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_guest_check" CHECK (NOT "guest" OR "status" IN ('PRESENT', 'LATE'));
