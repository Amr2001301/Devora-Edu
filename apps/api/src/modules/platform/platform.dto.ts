import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateCenterDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsString() @Matches(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/)
  slug!: string;

  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  branchName?: string;

  @IsString() @MinLength(2) @MaxLength(120)
  ownerName!: string;

  @IsOptional() @IsEmail() @MaxLength(254)
  ownerEmail?: string;

  @IsOptional() @IsString() @MaxLength(20)
  ownerPhone?: string;
}
