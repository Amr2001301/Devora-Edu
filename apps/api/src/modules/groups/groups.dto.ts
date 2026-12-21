import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { FEE_TYPES, GRADES, MAX_AMOUNT, MAX_INSTALLMENTS, MAX_SLOTS_PER_GROUP, type FeeType, type Grade } from '@devora/shared';

/** One weekly meeting. Length and overlap rules are checked by the service (shared `validSlot`). */
export class SlotDto {
  /** 0 = Sunday … 6 = Saturday (JS getDay). */
  @IsInt() @Min(0) @Max(6)
  weekday!: number;

  /** Minutes from midnight in the center's time zone. */
  @IsInt() @Min(0) @Max(1440)
  startMin!: number;

  @IsInt() @Min(0) @Max(1440)
  endMin!: number;

  @IsUUID('4')
  roomId!: string;
}

export class CreateGroupDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name!: string;

  @IsString() @MinLength(2) @MaxLength(60)
  subject!: string;

  @IsIn(GRADES)
  grade!: Grade;

  @IsUUID('4')
  branchId!: string;

  /** Membership id of a teacher of this center. */
  @IsUUID('4')
  teacherId!: string;

  @IsInt() @Min(1) @Max(1000)
  capacity!: number;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_SLOTS_PER_GROUP) @ValidateNested({ each: true }) @Type(() => SlotDto)
  slots!: SlotDto[];

  /** How students pay; null = not billed. Changing it affects future charges only. */
  @IsOptional() @IsIn(FEE_TYPES)
  feeType?: FeeType | null;

  /** Piasters: the month, one session, or the whole course. */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_AMOUNT)
  feeAmount?: number;

  /** COURSE only. */
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INSTALLMENTS)
  installments?: number;
}

/** Partial edit. `slots` replaces the whole weekly schedule; moving to another branch needs new slots. */
export class UpdateGroupDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string;

  @IsOptional() @IsString() @MinLength(2) @MaxLength(60)
  subject?: string;

  @IsOptional() @IsIn(GRADES)
  grade?: Grade;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsUUID('4')
  teacherId?: string;

  @IsOptional() @IsInt() @Min(1) @Max(1000)
  capacity?: number;

  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_SLOTS_PER_GROUP) @ValidateNested({ each: true }) @Type(() => SlotDto)
  slots?: SlotDto[];

  /** How students pay; null = not billed. Changing it affects future charges only. */
  @IsOptional() @IsIn(FEE_TYPES)
  feeType?: FeeType | null;

  /** Piasters: the month, one session, or the whole course. */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_AMOUNT)
  feeAmount?: number;

  /** COURSE only. */
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INSTALLMENTS)
  installments?: number;
}

export const GROUP_STATUSES = ['all', 'active', 'inactive'] as const;

export class ListGroupsQuery {
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsUUID('4')
  teacherId?: string;

  @IsOptional() @IsIn(GRADES)
  grade?: Grade;

  @IsOptional() @IsIn(GROUP_STATUSES)
  status?: (typeof GROUP_STATUSES)[number];
}

export class EnrollDto {
  @IsUUID('4')
  studentId!: string;
}
