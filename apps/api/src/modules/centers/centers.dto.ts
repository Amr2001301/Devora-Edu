import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ABSENCE_DELAY_MAX } from '@devora/shared';
import { NumeralSystem } from '@prisma/client';

export class UpdateCenterDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsIn(['ar', 'en'])
  defaultLocale?: 'ar' | 'en';

  /** Decision #12: Western digits by default; a center may switch to Arabic-Indic. */
  @IsOptional() @IsIn(Object.values(NumeralSystem))
  numeralSystem?: NumeralSystem;

  /** Minutes before an absence notice goes to the guardian (0 = right away). */
  @IsOptional() @IsInt() @Min(0) @Max(ABSENCE_DELAY_MAX)
  absenceNoticeDelayMin?: number;
}
