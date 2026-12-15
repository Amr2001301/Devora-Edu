import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { NumeralSystem } from '@prisma/client';

export class UpdateCenterDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsIn(['ar', 'en'])
  defaultLocale?: 'ar' | 'en';

  /** Decision #12: Western digits by default; a center may switch to Arabic-Indic. */
  @IsOptional() @IsIn(Object.values(NumeralSystem))
  numeralSystem?: NumeralSystem;
}
