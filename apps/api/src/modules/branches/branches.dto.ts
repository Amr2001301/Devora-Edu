import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Digits, spaces, + and - only; an empty string clears the field. */
const PHONE_RE = /^(?:[+\d][\d\s-]{5,19})?$/;

export class CreateBranchDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name!: string;

  @IsOptional() @IsString() @MaxLength(200)
  address?: string;

  /** Branch landline or mobile, shown on receipts. */
  @IsOptional() @IsString() @Matches(PHONE_RE)
  phone?: string;
}

export class UpdateBranchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string;

  @IsOptional() @IsString() @MaxLength(200)
  address?: string;

  @IsOptional() @IsString() @Matches(PHONE_RE)
  phone?: string;
}
