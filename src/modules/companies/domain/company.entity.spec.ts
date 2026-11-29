import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Company } from './company.entity.js';
import {
  CompanyInvalidNameError,
  CompanyInvalidSlugError,
  CompanyNoChangesError,
} from './errors/company.errors.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');

describe('Company', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('create', () => {
    it('creates a company with id, normalized values and timestamps', () => {
      const company = Company.create({
        id: ID,
        name: '  ACME Empresarial  ',
        slug: '  ACME-Empresarial  ',
      });

      expect(company.id).toBe(ID);
      expect(company.name).toBe('ACME Empresarial');
      expect(company.slug).toBe('acme-empresarial');
      expect(company.createdAt).toEqual(new Date('2026-02-01T10:00:00.000Z'));
      expect(company.updatedAt).toEqual(new Date('2026-02-01T10:00:00.000Z'));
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
    it('restores a persisted company with its timestamps', () => {
      const company = Company.reconstitute({
        id: ID,
        name: '  ACME  ',
        slug: '  ACME  ',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      expect(company.id).toBe(ID);
      expect(company.name).toBe('ACME');
      expect(company.slug).toBe('acme');
      expect(company.createdAt).toBe(CREATED_AT);
      expect(company.updatedAt).toBe(UPDATED_AT);
    });
  });

  describe('update', () => {
    it('updates only the name and refreshes updatedAt', () => {
      const company = Company.reconstitute({
        id: ID,
        name: 'ACME',
        slug: 'acme',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      company.update({ name: '  New Name  ' });

      expect(company.name).toBe('New Name');
      expect(company.slug).toBe('acme');
      expect(company.updatedAt).toEqual(new Date('2026-02-01T10:00:00.000Z'));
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
});
