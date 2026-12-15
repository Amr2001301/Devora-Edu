import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListRoomsQuery {
  @IsOptional() @IsUUID('4')
  branchId?: string;
}

export class CreateRoomDto {
  @IsUUID('4')
  branchId!: string;

  @IsString() @MinLength(1) @MaxLength(60)
  name!: string;

  @Type(() => Number) @IsInt() @Min(1) @Max(1000)
  capacity!: number;
}

export class UpdateRoomDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  name?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000)
  capacity?: number;
}
