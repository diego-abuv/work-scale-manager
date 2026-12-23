import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { PASSWORD_POLICY_DESCRIPTION } from '../../domain/password-policy.js';
import { IsStrongPassword } from '../validators/strong-password.validator.js';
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
    description: PASSWORD_POLICY_DESCRIPTION,
  })
  @IsString()
  @IsStrongPassword()
  password: string;

  @ApiProperty({ enum: USER_ROLES, example: 'HR' })
  @IsIn(USER_ROLES)
  role: UserRole;

  @ApiProperty({
    example: 'd03843c5-1913-429f-9c46-574ecf64737f',
    required: false,
    description: 'Required when role is EMPLOYEE',
  })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}
