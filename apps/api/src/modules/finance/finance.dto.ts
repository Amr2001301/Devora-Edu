import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { MAX_AMOUNT, PAYMENT_METHODS, type PaymentMethod } from '@devora/shared';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Part of a payment going to one charge. */
export class ReceiptLineDto {
  @IsUUID('4')
  chargeId!: string;

  @IsInt() @Min(1) @Max(MAX_AMOUNT)
  amount!: number;
}

export class CreateReceiptDto {
  @IsUUID('4')
  studentId!: string;

  @IsIn(PAYMENT_METHODS)
  method!: PaymentMethod;

  /** Wallet / InstaPay transaction reference (required for those methods). */
  @IsOptional() @IsString() @MinLength(3) @MaxLength(60)
  reference?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => ReceiptLineDto)
  lines!: ReceiptLineDto[];
}

export class VoidReceiptDto {
  @IsString() @MinLength(3) @MaxLength(200)
  reason!: string;
}

export class DiscountDto {
  /** The charge's whole discount (replaces the previous one); 0 removes it. */
  @IsInt() @Min(0) @Max(MAX_AMOUNT)
  discount!: number;

  @IsString() @MinLength(3) @MaxLength(200)
  reason!: string;
}

export const RECEIPT_STATUSES = ['all', 'valid', 'void'] as const;

export class ListReceiptsQuery {
  /** Center-time days, inclusive; default today. At most 93 days apart. */
  @IsOptional() @Matches(DAY)
  from?: string;

  @IsOptional() @Matches(DAY)
  to?: string;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsUUID('4')
  studentId?: string;

  @IsOptional() @IsIn(PAYMENT_METHODS)
  method?: PaymentMethod;

  @IsOptional() @IsIn(RECEIPT_STATUSES)
  status?: (typeof RECEIPT_STATUSES)[number];
}

export class OverdueQuery {
  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsUUID('4')
  groupId?: string;
}

export class PayersQuery {
  /** Name, code or mobile. */
  @IsString() @MinLength(1) @MaxLength(60)
  q!: string;
}
