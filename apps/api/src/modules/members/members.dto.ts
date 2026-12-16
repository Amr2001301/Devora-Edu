import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CenterRole } from '@prisma/client';

/** Staff-side roles that can be granted from the members screen (students/parents come with their profiles). */
export const ASSIGNABLE_ROLES = [CenterRole.OWNER, CenterRole.TEACHER, CenterRole.STAFF, CenterRole.ACCOUNTANT] as const;

export class CreateMemberDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsOptional() @IsEmail() @MaxLength(254)
  email?: string;

  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsEnum(ASSIGNABLE_ROLES, { each: true })
  roles!: CenterRole[];

  @IsOptional() @IsBoolean()
  allBranches?: boolean;

  @IsOptional() @IsArray() @ArrayUnique() @IsUUID('4', { each: true })
  branchIds?: string[];
}

/** Roles and branch scope of an existing member. Contact details belong to the person's own account. */
export class UpdateMemberDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsEnum(ASSIGNABLE_ROLES, { each: true })
  roles?: CenterRole[];

  @IsOptional() @IsBoolean()
  allBranches?: boolean;

  @IsOptional() @IsArray() @ArrayUnique() @IsUUID('4', { each: true })
  branchIds?: string[];
}
