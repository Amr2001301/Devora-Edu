import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min, ValidateNested } from 'class-validator';
import { ATTENDANCE_STATUSES, GUEST_STATUSES, type AttendanceStatus } from '@devora/shared';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class DayQuery {
  /** Center-time calendar day; defaults to today. */
  @IsOptional() @Matches(DAY)
  date?: string;

  @IsOptional() @IsUUID('4')
  branchId?: string;
}

/** Identifies one meeting: a group, a day, and the slot's start time. */
export class SessionQuery {
  @IsUUID('4')
  groupId!: string;

  @Matches(DAY)
  date!: string;

  @Type(() => Number) @IsInt() @Min(0) @Max(1439)
  startMin!: number;
}

export class MarkDto {
  @IsUUID('4')
  studentId!: string;

  @IsIn(ATTENDANCE_STATUSES)
  status!: AttendanceStatus;

  /** Attending without being enrolled in the group (present or late only). */
  @IsOptional() @IsBoolean()
  guest?: boolean;
}

export class SaveSessionDto extends SessionQuery {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => MarkDto)
  marks!: MarkDto[];
}

/** The front desk types a student code and presses Enter. */
export class MarkByCodeDto extends SessionQuery {
  @IsInt() @Min(1) @Max(99_999_999)
  code!: number;

  @IsOptional() @IsBoolean()
  guest?: boolean;

  @IsOptional() @IsIn(GUEST_STATUSES)
  status?: 'PRESENT' | 'LATE';
}

export class HistoryQuery {
  /** YYYY-MM in center time; defaults to this month. */
  @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month?: string;
}
