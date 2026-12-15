import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateBranchDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name!: string;

  @IsOptional() @IsString() @MaxLength(200)
  address?: string;

  /** Branch landline or mobile, shown on receipts. Digits, spaces, + and - only. */
  @IsOptional() @IsString() @Matches(/^[+\d][\d\s-]{5,19}$/)
  phone?: string;
}

export class UpdateBranchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string;

  @IsOptional() @IsString() @MaxLength(200)
  address?: string;

  @IsOptional() @IsString() @Matches(/^[+\d][\d\s-]{5,19}$/)
  phone?: string;
}
