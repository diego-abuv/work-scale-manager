import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
export class CreateDepartmentDto {
  @ApiProperty({ example: 'Production' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;
}
export class UpdateDepartmentDto extends CreateDepartmentDto {}
export class ListDepartmentsQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Transform(({ value }: TransformFnParams) => Number(value))
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Transform(({ value }: TransformFnParams) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
  @ApiPropertyOptional({ example: 'prod' })
  @IsOptional()
  @IsString()
  search?: string;
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }: TransformFnParams) =>
    value === 'true' ? true : value === 'false' ? false : (value as unknown),
  )
  @IsBoolean()
  isActive?: boolean;
}
export class DepartmentResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
export class PaginatedDepartmentsResponseDto {
  @ApiProperty({ type: [DepartmentResponseDto] }) data: DepartmentResponseDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}
