import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
export class CreateEmployeeDto {
  @ApiProperty({ example: 'Ana Silva' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name: string;
  @ApiProperty({ example: 'ana@acme.com' }) @IsEmail() email: string;
  @ApiProperty({
    example: '529.982.247-25',
    description: 'CPF, formatted or digits only',
  })
  @IsString()
  document: string;
  @ApiProperty({ example: '2026-01-10' }) @IsDateString() hireDate: string;
  @ApiProperty({ example: 'd03843c5-1913-429f-9c46-574ecf64737f' })
  @IsUUID()
  departmentId: string;
}
export class UpdateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() document?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() hireDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
}
export class DeactivateEmployeeDto {
  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @IsDateString()
  terminationDate?: string;
}
export class ListEmployeesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: TransformFnParams) => Number(value))
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: TransformFnParams) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: TransformFnParams) =>
    value === 'true' ? true : value === 'false' ? false : (value as unknown),
  )
  @IsBoolean()
  isActive?: boolean;
}
export class EmployeeResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() email: string;
  @ApiProperty() document: string;
  @ApiProperty() hireDate: Date;
  @ApiProperty() departmentId: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ nullable: true, type: String }) terminationDate: Date | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
