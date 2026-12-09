import { ApiProperty } from '@nestjs/swagger';
import { CompanyStatus } from '../../domain/company.entity.js';

export class CompanyResponseDto {
  @ApiProperty({ example: 'c03843c5-1913-429f-9c46-574ecf64737f' })
  id: string;

  @ApiProperty({ example: 'ACME Empresarial' })
  name: string;

  @ApiProperty({ example: 'acme' })
  slug: string;

  @ApiProperty({
    enum: CompanyStatus,
    example: CompanyStatus.PENDING,
  })
  status: CompanyStatus;

  @ApiProperty({
    example: '2026-01-01T12:00:00.000Z',
    nullable: true,
    type: String,
  })
  provisionedAt: Date | null;

  @ApiProperty({ example: '2025-10-25T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2025-10-26T12:00:00.000Z' })
  updatedAt: Date;
}
