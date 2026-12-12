import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

function normalizeEmail({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

export class LoginRequestDto {
  @ApiProperty({ example: 'c03843c5-1913-429f-9c46-574ecf64737f' })
  @IsUUID()
  companyId: string;

  @ApiProperty({ example: 'ana@acme.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Secret123!' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  password: string;
}
