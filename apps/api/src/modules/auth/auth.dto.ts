import { IsString, Length, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  /** Email or Egyptian mobile number. */
  @IsString() @MinLength(3) @MaxLength(254)
  identifier!: string;

  @IsString() @MinLength(1) @MaxLength(128)
  password!: string;
}

export class VerifyTwoFactorDto {
  @IsString() @MaxLength(2048)
  challengeToken!: string;

  @IsString() @Length(6, 6)
  code!: string;
}

export class RefreshDto {
  @IsString() @MinLength(20) @MaxLength(200)
  refreshToken!: string;
}

export class ChangePasswordDto {
  @IsString() @MaxLength(128)
  currentPassword!: string;

  @IsString() @MaxLength(128)
  newPassword!: string;
}

export class EnableTwoFactorDto {
  @IsString() @Length(6, 6)
  code!: string;
}
