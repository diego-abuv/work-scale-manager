import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Company, CompanyStatus } from './company.entity.js';
import {
  CompanyInvalidNameError,
  CompanyInvalidSlugError,
  CompanyNoChangesError,
} from './errors/company.errors.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');
const NOW = new Date('2026-02-01T10:00:00.000Z');

function persistedCompany(
  overrides: Partial<Parameters<typeof Company.reconstitute>[0]> = {},
): Company {
  return Company.reconstitute({
    id: ID,
    name: 'ACME',
    slug: 'acme',
    status: CompanyStatus.PENDING,
    provisionedAt: null,
    provisioningError: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  });
}

describe('Company', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('create', () => {
    it('creates a pending company with id, normalized values and timestamps', () => {
      const company = Company.create({
        id: ID,
        name: '  ACME Empresarial  ',
        slug: '  ACME-Empresarial  ',
      });

      expect(company.id).toBe(ID);
      expect(company.name).toBe('ACME Empresarial');
      expect(company.slug).toBe('acme-empresarial');
      expect(company.status).toBe(CompanyStatus.PENDING);
      expect(company.provisionedAt).toBeNull();
      expect(company.provisioningError).toBeNull();
      expect(company.createdAt).toEqual(NOW);
      expect(company.updatedAt).toEqual(NOW);
    });

    it.each(['', ' ', '   ', 'A', ' A '])('rejects invalid name %j', (name) => {
      expect(() => Company.create({ id: ID, name, slug: 'acme' })).toThrow(
        CompanyInvalidNameError,
      );
    });

    it('rejects a name longer than 100 characters', () => {
      expect(() =>
        Company.create({ id: ID, name: 'a'.repeat(101), slug: 'acme' }),
      ).toThrow(CompanyInvalidNameError);
    });

    it.each([
      '',
      ' ',
      'a',
      'ACME Corp',
      '-acme',
      'acme-',
      'acme--corp',
      'acme_corp',
    ])('rejects invalid slug %j', (slug) => {
      expect(() => Company.create({ id: ID, name: 'ACME', slug })).toThrow(
        CompanyInvalidSlugError,
      );
    });

    it('rejects a slug longer than 50 characters', () => {
      expect(() =>
        Company.create({ id: ID, name: 'ACME', slug: 'a'.repeat(51) }),
      ).toThrow(CompanyInvalidSlugError);
    });
  });

  describe('reconstitute', () => {
    it('restores a persisted company with its provisioning state', () => {
      const company = persistedCompany({
        name: '  ACME  ',
        slug: '  ACME  ',
        status: CompanyStatus.ACTIVE,
        provisionedAt: UPDATED_AT,
      });

      expect(company.id).toBe(ID);
      expect(company.name).toBe('ACME');
      expect(company.slug).toBe('acme');
      expect(company.status).toBe(CompanyStatus.ACTIVE);
      expect(company.provisionedAt).toBe(UPDATED_AT);
      expect(company.createdAt).toBe(CREATED_AT);
      expect(company.updatedAt).toBe(UPDATED_AT);
    });
  });

  describe('update', () => {
    it('updates only the name and refreshes updatedAt', () => {
      const company = persistedCompany();

      company.update({ name: '  New Name  ' });

      expect(company.name).toBe('New Name');
      expect(company.slug).toBe('acme');
      expect(company.status).toBe(CompanyStatus.PENDING);
      expect(company.updatedAt).toEqual(NOW);
      expect(company.createdAt).toBe(CREATED_AT);
    });

    it('updates only the slug and normalizes it', () => {
      const company = Company.create({
        id: ID,
        name: 'ACME',
        slug: 'acme',
      });

      company.update({ slug: '  NEW-SLUG  ' });

      expect(company.name).toBe('ACME');
      expect(company.slug).toBe('new-slug');
    });

    it('rejects an empty update', () => {
      const company = Company.create({
        id: ID,
        name: 'ACME',
        slug: 'acme',
      });

      expect(() => company.update({})).toThrow(CompanyNoChangesError);
    });

    it('does not mutate when the update is invalid', () => {
      const company = Company.create({
        id: ID,
        name: 'ACME',
        slug: 'acme',
      });

      expect(() => company.update({ name: 'A' })).toThrow(
        CompanyInvalidNameError,
      );
      expect(company.name).toBe('ACME');
      expect(company.slug).toBe('acme');
    });
  });

  describe('provisioning state', () => {
    it('marks the company active and records the provisioning time', () => {
      const company = persistedCompany({
        status: CompanyStatus.FAILED,
        provisioningError: 'previous failure',
      });

      company.markActive();

      expect(company.status).toBe(CompanyStatus.ACTIVE);
      expect(company.provisionedAt).toEqual(NOW);
      expect(company.provisioningError).toBeNull();
      expect(company.updatedAt).toEqual(NOW);
    });

    it('confirms an active company without changing the provisioning time', () => {
      const company = persistedCompany({
        status: CompanyStatus.ACTIVE,
        provisionedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      company.confirmActive();

      expect(company.status).toBe(CompanyStatus.ACTIVE);
      expect(company.provisionedAt).toEqual(
        new Date('2026-01-02T10:00:00.000Z'),
      );
      expect(company.provisioningError).toBeNull();
      expect(company.updatedAt).toEqual(NOW);
    });

    it('marks the company failed with a trimmed error', () => {
      const company = persistedCompany();

      company.markFailed('  migration failed  ');

      expect(company.status).toBe(CompanyStatus.FAILED);
      expect(company.provisionedAt).toBeNull();
      expect(company.provisioningError).toBe('migration failed');
      expect(company.updatedAt).toEqual(NOW);
    });

    it('uses a fallback message for an empty failure reason', () => {
      const company = persistedCompany();

      company.markFailed('   ');

      expect(company.provisioningError).toBe('Unknown provisioning error');
    });
  });
});
