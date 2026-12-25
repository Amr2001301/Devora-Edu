-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('RENT', 'SALARIES', 'UTILITIES', 'SUPPLIES', 'MAINTENANCE', 'MARKETING', 'OTHER');

-- AlterTable
ALTER TABLE "Receipt" ADD COLUMN     "drawerCloseId" UUID,
ADD COLUMN     "voidCloseId" UUID;

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "description" TEXT NOT NULL,
    "spentOn" DATE NOT NULL,
    "fromDrawer" BOOLEAN NOT NULL DEFAULT false,
    "drawerCloseId" UUID,
    "voidCloseId" UUID,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" UUID,
    "voidReason" TEXT,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DrawerClose" (
    "id" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedById" UUID NOT NULL,
    "opening" INTEGER NOT NULL,
    "cashIn" INTEGER NOT NULL,
    "cashOut" INTEGER NOT NULL,
    "reversals" INTEGER NOT NULL,
    "expected" INTEGER NOT NULL,
    "counted" INTEGER NOT NULL,
    "difference" INTEGER NOT NULL,
    "differenceReason" TEXT,
    "handedOver" INTEGER NOT NULL,
    "carried" INTEGER NOT NULL,
    "digitalIn" INTEGER NOT NULL,
    "receiptCount" INTEGER NOT NULL,
    "expenseCount" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "DrawerClose_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Expense_centerId_spentOn_idx" ON "Expense"("centerId", "spentOn");

-- CreateIndex
CREATE INDEX "Expense_branchId_drawerCloseId_idx" ON "Expense"("branchId", "drawerCloseId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_centerId_id_key" ON "Expense"("centerId", "id");

-- CreateIndex
CREATE INDEX "DrawerClose_centerId_closedAt_idx" ON "DrawerClose"("centerId", "closedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DrawerClose_centerId_id_key" ON "DrawerClose"("centerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DrawerClose_branchId_number_key" ON "DrawerClose"("branchId", "number");

-- CreateIndex
CREATE INDEX "Receipt_branchId_drawerCloseId_idx" ON "Receipt"("branchId", "drawerCloseId");

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_centerId_drawerCloseId_fkey" FOREIGN KEY ("centerId", "drawerCloseId") REFERENCES "DrawerClose"("centerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_centerId_voidCloseId_fkey" FOREIGN KEY ("centerId", "voidCloseId") REFERENCES "DrawerClose"("centerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_centerId_drawerCloseId_fkey" FOREIGN KEY ("centerId", "drawerCloseId") REFERENCES "DrawerClose"("centerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_centerId_voidCloseId_fkey" FOREIGN KEY ("centerId", "voidCloseId") REFERENCES "DrawerClose"("centerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DrawerClose" ADD CONSTRAINT "DrawerClose_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrawerClose" ADD CONSTRAINT "DrawerClose_centerId_branchId_fkey" FOREIGN KEY ("centerId", "branchId") REFERENCES "Branch"("centerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Money rules the database enforces too.
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_check" CHECK ("amount" > 0 AND "amount" <= 100000000);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_drawer_cash_check" CHECK (NOT "fromDrawer" OR "method" = 'CASH');
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_drawer_link_check" CHECK ("fromDrawer" OR ("drawerCloseId" IS NULL AND "voidCloseId" IS NULL));
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_void_check" CHECK (
  ("voidedAt" IS NULL AND "voidedById" IS NULL AND "voidReason" IS NULL)
  OR ("voidedAt" IS NOT NULL AND "voidedById" IS NOT NULL AND "voidReason" IS NOT NULL)
);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_void_close_check" CHECK ("voidCloseId" IS NULL OR ("voidedAt" IS NOT NULL AND "drawerCloseId" IS NOT NULL));
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_void_close_check" CHECK ("voidCloseId" IS NULL OR ("voidedAt" IS NOT NULL AND "drawerCloseId" IS NOT NULL));
ALTER TABLE "DrawerClose" ADD CONSTRAINT "DrawerClose_math_check" CHECK (
  "number" > 0 AND "opening" >= 0 AND "cashIn" >= 0 AND "cashOut" >= 0 AND "digitalIn" >= 0
  AND "counted" >= 0 AND "handedOver" >= 0 AND "handedOver" <= "counted"
  AND "receiptCount" >= 0 AND "expenseCount" >= 0
  AND "expected" = "opening" + "cashIn" - "cashOut" + "reversals"
  AND "difference" = "counted" - "expected"
  AND "carried" = "counted" - "handedOver"
  AND ("difference" = 0 OR "differenceReason" IS NOT NULL)
);
