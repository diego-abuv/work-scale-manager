import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

function trimString({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim() : raw;
}

function normalizeSlug({ value }: TransformFnParams): unknown {
  const raw = value as unknown;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

export class UpdateCompanyRequestDto {
  @ApiProperty({ example: 'ACME Empresarial', required: false })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiProperty({ example: 'acme', required: false })
  @Transform(normalizeSlug)
  @IsOptional()
  @IsString()
  @Length(2, 50)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be a kebab-case value',
  })
  slug?: string;
}
