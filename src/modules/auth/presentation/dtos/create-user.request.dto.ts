import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { USER_ROLES, type UserRole } from '../../domain/user.entity.js';

function normalizeEmail({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

export class CreateUserRequestDto {
  @ApiProperty({ example: 'ana@acme.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'secret123' })
  @IsString()
  @MinLength(8)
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
