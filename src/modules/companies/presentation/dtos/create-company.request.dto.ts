import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

function trimString({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim() : raw;
}

function normalizeSlug({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

export class CreateCompanyRequestDto {
  @ApiProperty({ example: 'ACME Empresarial' })
  @Transform(trimString)
  @IsNotEmpty()
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: 'acme' })
  @Transform(normalizeSlug)
  @IsNotEmpty()
  @IsString()
  @Length(2, 50)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be a kebab-case value',
  })
  slug: string;
}
