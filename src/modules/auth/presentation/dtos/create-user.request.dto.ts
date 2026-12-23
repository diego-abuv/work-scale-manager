import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  USER_ROLES,
  type UserRole,
} from '../../../../shared/auth/user-role.js';

function normalizeEmail({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

export class CreateUserRequestDto {
  @ApiProperty({ example: 'ana@acme.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'Secret123!',
    description:
      'At least 8 characters and at most 72 bytes, with lowercase, uppercase, number and special character',
  })
  @IsString()
  @MinLength(8, { message: 'password must have at least 8 characters' })
  @MaxLength(72, { message: 'password must have at most 72 bytes' })
  @Matches(/[a-z]/, { message: 'password must contain a lowercase letter' })
  @Matches(/[A-Z]/, { message: 'password must contain an uppercase letter' })
  @Matches(/[0-9]/, { message: 'password must contain a number' })
  @Matches(/[^A-Za-z0-9]/, {
    message: 'password must contain a special character',
  })
  password: string;

  @ApiProperty({ enum: USER_ROLES, example: 'HR' })
  @IsIn(USER_ROLES)
  role: UserRole;

  @ApiProperty({
    example: 'd03843c5-1913-429f-9c46-574ecf64737f',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}
