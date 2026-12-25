import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { EXPENSE_CATEGORIES, MAX_AMOUNT, PAYMENT_METHODS, type ExpenseCategory, type PaymentMethod } from '@devora/shared';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class DrawerQuery {
  @IsUUID('4')
  branchId!: string;
}

export class CloseDrawerDto {
  @IsUUID('4')
  branchId!: string;

  /** The last close the cashier's screen was based on (null: none yet). A second click, or another desk closing first, is refused. */
  @ValidateIf((o: CloseDrawerDto) => o.lastCloseId !== null) @IsUUID('4')
  lastCloseId!: string | null;

  /** The expected amount the cashier saw: if the drawer changed since, the close is refused (count again). */
  @IsInt() @Min(-2_000_000_000) @Max(2_000_000_000)
  expected!: number;

  @IsInt() @Min(0) @Max(MAX_AMOUNT)
  counted!: number;

  @IsInt() @Min(0) @Max(MAX_AMOUNT)
  handedOver!: number;

  /** Required when counted ≠ expected. */
  @IsOptional() @IsString() @MaxLength(300)
  differenceReason?: string;

  @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

export class ClosesQuery {
  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @Matches(DAY)
  from?: string;

  @IsOptional() @Matches(DAY)
  to?: string;
}

export class CreateExpenseDto {
  @IsUUID('4')
  branchId!: string;

  @IsIn(EXPENSE_CATEGORIES)
  category!: ExpenseCategory;

  @IsInt() @Min(1) @Max(MAX_AMOUNT)
  amount!: number;

  @IsIn(PAYMENT_METHODS)
  method!: PaymentMethod;

  @IsOptional() @IsString() @MaxLength(60)
  reference?: string;

  @IsString() @MinLength(2) @MaxLength(200)
  description!: string;

  /** Center day; default today. The desk: today only. */
  @IsOptional() @Matches(DAY)
  spentOn?: string;

  /** Cash paid out of the branch drawer (counted at its next close). The desk: always. */
  @IsBoolean()
  fromDrawer!: boolean;
}

export class ListExpensesQuery {
  @IsOptional() @Matches(DAY)
  from?: string;

  @IsOptional() @Matches(DAY)
  to?: string;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsIn(EXPENSE_CATEGORIES)
  category?: ExpenseCategory;

  @IsOptional() @IsIn(['all', 'valid', 'void'])
  status?: 'all' | 'valid' | 'void';
}

export class VoidExpenseDto {
  @IsString() @MinLength(3) @MaxLength(200)
  reason!: string;
}
