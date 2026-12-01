import { describe, expect, it } from 'vitest';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import { CompanyResponseDto } from '../dtos/company.response.dto.js';
import { toCompanyResponse } from './company-response.mapper.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');

describe('toCompanyResponse', () => {
  it('maps all domain fields to the response DTO', () => {
    const company = Company.reconstitute({
      id: ID,
      name: 'ACME',
      slug: 'acme',
      status: CompanyStatus.ACTIVE,
      provisionedAt: UPDATED_AT,
      provisioningError: null,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });

    const response = toCompanyResponse(company);

    expect(response).toBeInstanceOf(CompanyResponseDto);
    expect(response).toEqual({
      id: ID,
      name: 'ACME',
      slug: 'acme',
      status: CompanyStatus.ACTIVE,
      provisionedAt: UPDATED_AT,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });
  });
});
