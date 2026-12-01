import { describe, expect, it } from 'vitest';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import { toDomain, toPersistence } from './company.mapper.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');

describe('company mapper', () => {
  it('maps a prisma record to a domain entity', () => {
    const company = toDomain({
      id: ID,
      name: 'ACME',
      slug: 'acme',
      status: 'ACTIVE',
      provisionedAt: UPDATED_AT,
      provisioningError: null,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });

    expect(company).toBeInstanceOf(Company);
    expect(company.id).toBe(ID);
    expect(company.name).toBe('ACME');
    expect(company.slug).toBe('acme');
    expect(company.status).toBe(CompanyStatus.ACTIVE);
    expect(company.provisionedAt).toBe(UPDATED_AT);
    expect(company.provisioningError).toBeNull();
    expect(company.createdAt).toBe(CREATED_AT);
    expect(company.updatedAt).toBe(UPDATED_AT);
  });

  it('maps a domain entity to persistence data', () => {
    const company = Company.create({ id: ID, name: 'ACME', slug: 'acme' });

    expect(toPersistence(company)).toEqual({
      id: ID,
      name: 'ACME',
      slug: 'acme',
      status: CompanyStatus.PENDING,
      provisionedAt: null,
      provisioningError: null,
    });
  });
});
