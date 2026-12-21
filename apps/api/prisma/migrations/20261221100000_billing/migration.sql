-- CreateEnum
CREATE TYPE "FeeType" AS ENUM ('MONTHLY', 'PER_SESSION', 'COURSE');

-- CreateEnum
CREATE TYPE "ChargeKind" AS ENUM ('MONTHLY', 'SESSION', 'INSTALLMENT');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'WALLET', 'INSTAPAY');

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "receiptSeq" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "feeAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "feeType" "FeeType",
ADD COLUMN     "installments" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "Charge" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "kind" "ChargeKind" NOT NULL,
    "key" TEXT NOT NULL,
    "period" TEXT,
    "sessionId" UUID,
    "installmentNo" INTEGER,
    "installmentOf" INTEGER,
    "dueDate" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "discountReason" TEXT,
    "discountById" UUID,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Charge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "studentId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" UUID,
    "voidReason" TEXT,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptLine" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "receiptId" UUID NOT NULL,
    "chargeId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiptLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Charge_centerId_studentId_dueDate_idx" ON "Charge"("centerId", "studentId", "dueDate");

-- CreateIndex
CREATE INDEX "Charge_centerId_branchId_dueDate_idx" ON "Charge"("centerId", "branchId", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_centerId_id_key" ON "Charge"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_groupId_studentId_key_key" ON "Charge"("groupId", "studentId", "key");

-- CreateIndex
CREATE INDEX "Receipt_centerId_createdAt_idx" ON "Receipt"("centerId", "createdAt");

-- CreateIndex
CREATE INDEX "Receipt_centerId_studentId_idx" ON "Receipt"("centerId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_centerId_id_key" ON "Receipt"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_branchId_number_key" ON "Receipt"("branchId", "number");

-- CreateIndex
CREATE INDEX "ReceiptLine_centerId_chargeId_idx" ON "ReceiptLine"("centerId", "chargeId");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptLine_receiptId_chargeId_key" ON "ReceiptLine"("receiptId", "chargeId");

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_centerId_groupId_fkey" FOREIGN KEY ("centerId", "groupId") REFERENCES "Group"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_centerId_sessionId_fkey" FOREIGN KEY ("centerId", "sessionId") REFERENCES "ClassSession"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_centerId_studentId_fkey" FOREIGN KEY ("centerId", "studentId") REFERENCES "Student"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptLine" ADD CONSTRAINT "ReceiptLine_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptLine" ADD CONSTRAINT "ReceiptLine_centerId_receiptId_fkey" FOREIGN KEY ("centerId", "receiptId") REFERENCES "Receipt"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptLine" ADD CONSTRAINT "ReceiptLine_centerId_chargeId_fkey" FOREIGN KEY ("centerId", "chargeId") REFERENCES "Charge"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Money invariants the database enforces on its own (integer piasters, never negative).
ALTER TABLE "Group" ADD CONSTRAINT "Group_fee_check" CHECK (
  "feeAmount" >= 0 AND "feeAmount" <= 100000000 AND "installments" BETWEEN 1 AND 12
  AND ("feeType" IS NULL OR "feeAmount" > 0)
);
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_receipt_seq_check" CHECK ("receiptSeq" >= 0);
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_amount_check" CHECK (
  "amount" > 0 AND "amount" <= 100000000 AND "discount" >= 0 AND "discount" <= "amount"
);
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_amount_check" CHECK ("amount" > 0 AND "amount" <= 100000000 AND "number" > 0);
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_void_check" CHECK (
  ("voidedAt" IS NULL AND "voidedById" IS NULL AND "voidReason" IS NULL)
  OR ("voidedAt" IS NOT NULL AND "voidedById" IS NOT NULL AND "voidReason" IS NOT NULL)
);
ALTER TABLE "ReceiptLine" ADD CONSTRAINT "ReceiptLine_amount_check" CHECK ("amount" > 0);
