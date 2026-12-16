import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { GRADES, GUARDIAN_RELATIONS, MAX_GUARDIANS, type Grade, type GuardianRelation } from '@devora/shared';

export class GuardianInputDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  /** Egyptian mobile; normalized (and rejected if invalid) by the service. */
  @IsString() @MaxLength(20)
  phone!: string;

  @IsIn(GUARDIAN_RELATIONS)
  relation!: GuardianRelation;

  @IsOptional() @IsBoolean()
  primary?: boolean;
}

export class CreateStudentDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsIn(GRADES)
  grade!: Grade;

  @IsUUID('4')
  branchId!: string;

  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @IsOptional() @IsString() @MaxLength(120)
  school?: string;

  @IsOptional() @IsString() @MaxLength(500)
  notes?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_GUARDIANS) @ValidateNested({ each: true }) @Type(() => GuardianInputDto)
  guardians!: GuardianInputDto[];

  /** The guardian agreed to the center storing this student's data. Must be true (CONSENT_REQUIRED). */
  @IsBoolean()
  consent!: boolean;

  /** Set after the user confirmed a POSSIBLE_DUPLICATE_STUDENT warning. */
  @IsOptional() @IsBoolean()
  allowDuplicate?: boolean;
}

/** Profile fields. An empty string clears an optional field. Guardians have their own routes. */
export class UpdateStudentDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsIn(GRADES)
  grade?: Grade;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @IsOptional() @IsString() @MaxLength(120)
  school?: string;

  @IsOptional() @IsString() @MaxLength(500)
  notes?: string;
}

export const STUDENT_SORTS = ['name', 'code', 'createdAt'] as const;
export const STUDENT_STATUSES = ['all', 'active', 'inactive'] as const;

export class ListStudentsQuery {
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;

  @IsOptional() @IsIn(GRADES)
  grade?: Grade;

  @IsOptional() @IsUUID('4')
  branchId?: string;

  @IsOptional() @IsIn(STUDENT_STATUSES)
  status?: (typeof STUDENT_STATUSES)[number];

  @IsOptional() @IsIn(STUDENT_SORTS)
  sort?: (typeof STUDENT_SORTS)[number];

  @IsOptional() @IsIn(['asc', 'desc'])
  dir?: 'asc' | 'desc';

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000)
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number;
}

export class LinkGuardianDto extends GuardianInputDto {}

export class UpdateLinkDto {
  @IsOptional() @IsIn(GUARDIAN_RELATIONS)
  relation?: GuardianRelation;

  /** Only `true` is meaningful: makes this guardian the primary contact (the previous one stops being primary). */
  @IsOptional() @IsBoolean()
  primary?: boolean;
}

export class UpdateGuardianDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;
}

export class GuardianLookupQuery {
  @IsString() @MaxLength(20)
  phone!: string;
}
