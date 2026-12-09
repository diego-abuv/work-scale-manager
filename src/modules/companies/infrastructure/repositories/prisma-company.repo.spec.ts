import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma-global/index.js';
import type { PrismaService } from '../../../../infra/prisma/prisma.service.js';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import {
  CompanyNotFoundError,
  CompanySlugTakenError,
} from '../../domain/errors/company.errors.js';
import { PrismaCompanyRepository } from './prisma-company.repo.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');
const RECORD = {
  id: ID,
  name: 'ACME',
  slug: 'acme',
  status: 'PENDING' as const,
  provisionedAt: null,
  provisioningError: null,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

function prismaError(code: 'P2002' | 'P2025' | 'P2034'): Error {
  return new Prisma.PrismaClientKnownRequestError('database error', {
    code,
    clientVersion: '7.10.1',
  });
}

describe('PrismaCompanyRepository', () => {
  const company = {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  let repository: PrismaCompanyRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new PrismaCompanyRepository({
      company,
    } as unknown as PrismaService);
  });

  describe('create', () => {
    it('persists the entity and maps the result to domain', async () => {
      company.create.mockResolvedValue(RECORD);
      const entity = Company.create({ id: ID, name: 'ACME', slug: 'acme' });

      const result = await repository.create(entity);

      expect(company.create).toHaveBeenCalledWith({
        data: {
          id: ID,
          name: 'ACME',
          slug: 'acme',
          status: CompanyStatus.PENDING,
          provisionedAt: null,
          provisioningError: null,
        },
      });
      expect(result).toBeInstanceOf(Company);
      expect(result.id).toBe(ID);
      expect(result.createdAt).toBe(CREATED_AT);
    });

    it('maps P2002 to CompanySlugTakenError', async () => {
      company.create.mockRejectedValue(prismaError('P2002'));

      await expect(
        repository.create(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toThrow(CompanySlugTakenError);
    });

    it('rethrows unknown errors', async () => {
      const error = new Error('connection lost');
      company.create.mockRejectedValue(error);

      await expect(
        repository.create(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toBe(error);
    });
  });

  describe('findAll', () => {
    it('orders by createdAt desc and maps every record', async () => {
      company.findMany.mockResolvedValue([RECORD]);

      const result = await repository.findAll();

      expect(company.findMany).toHaveBeenCalledWith({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      expect(result).toHaveLength(1);
      expect(result[0]?.slug).toBe('acme');
    });

    it('returns an empty array when there are no companies', async () => {
      company.findMany.mockResolvedValue([]);

      await expect(repository.findAll()).resolves.toEqual([]);
    });
  });

  describe('findById', () => {
    it('returns a mapped company when found', async () => {
      company.findUnique.mockResolvedValue(RECORD);

      const result = await repository.findById(ID);

      expect(company.findUnique).toHaveBeenCalledWith({ where: { id: ID } });
      expect(result?.id).toBe(ID);
    });

    it('returns null when not found', async () => {
      company.findUnique.mockResolvedValue(null);

      await expect(repository.findById(ID)).resolves.toBeNull();
    });
  });

  describe('findBySlug', () => {
    it('returns a mapped company when found', async () => {
      company.findUnique.mockResolvedValue(RECORD);

      const result = await repository.findBySlug('acme');

      expect(company.findUnique).toHaveBeenCalledWith({
        where: { slug: 'acme' },
      });
      expect(result?.slug).toBe('acme');
    });

    it('returns null when not found', async () => {
      company.findUnique.mockResolvedValue(null);

      await expect(repository.findBySlug('unknown')).resolves.toBeNull();
    });
  });

  describe('update', () => {
    it('updates by id and maps the result', async () => {
      company.update.mockResolvedValue({ ...RECORD, name: 'New Name' });
      const entity = Company.reconstitute({
        id: ID,
        name: 'New Name',
        slug: 'acme',
        status: CompanyStatus.PENDING,
        provisionedAt: null,
        provisioningError: null,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      const result = await repository.update(entity);

      expect(company.update).toHaveBeenCalledWith({
        where: { id: ID },
        data: { name: 'New Name', slug: 'acme' },
      });
      expect(result.name).toBe('New Name');
    });

    it('maps P2002 to CompanySlugTakenError', async () => {
      company.update.mockRejectedValue(prismaError('P2002'));

      await expect(
        repository.update(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toThrow(CompanySlugTakenError);
    });

    it('maps P2025 to CompanyNotFoundError', async () => {
      company.update.mockRejectedValue(prismaError('P2025'));

      await expect(
        repository.update(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toThrow(CompanyNotFoundError);
    });

    it('rethrows other prisma errors', async () => {
      const error = prismaError('P2034');
      company.update.mockRejectedValue(error);

      await expect(
        repository.update(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toBe(error);
    });
  });

  describe('updateProvisioningState', () => {
    it('persists status, provisionedAt and provisioningError', async () => {
      company.update.mockResolvedValue({
        ...RECORD,
        status: 'ACTIVE',
        provisionedAt: UPDATED_AT,
        provisioningError: null,
      });
      const entity = Company.reconstitute({
        id: ID,
        name: 'ACME',
        slug: 'acme',
        status: CompanyStatus.ACTIVE,
        provisionedAt: UPDATED_AT,
        provisioningError: null,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      const result = await repository.updateProvisioningState(entity);

      expect(company.update).toHaveBeenCalledWith({
        where: { id: ID },
        data: {
          status: CompanyStatus.ACTIVE,
          provisionedAt: UPDATED_AT,
          provisioningError: null,
        },
      });
      expect(result.status).toBe(CompanyStatus.ACTIVE);
      expect(result.provisionedAt).toBe(UPDATED_AT);
    });

    it('maps P2025 to CompanyNotFoundError', async () => {
      company.update.mockRejectedValue(prismaError('P2025'));

      await expect(
        repository.updateProvisioningState(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toThrow(CompanyNotFoundError);
    });

    it('rethrows unknown errors', async () => {
      const error = new Error('connection lost');
      company.update.mockRejectedValue(error);

      await expect(
        repository.updateProvisioningState(
          Company.create({ id: ID, name: 'ACME', slug: 'acme' }),
        ),
      ).rejects.toBe(error);
    });
  });

  describe('delete', () => {
    it('deletes by id', async () => {
      company.delete.mockResolvedValue(RECORD);

      await repository.delete(ID);

      expect(company.delete).toHaveBeenCalledWith({ where: { id: ID } });
    });

    it('maps P2025 to CompanyNotFoundError', async () => {
      company.delete.mockRejectedValue(prismaError('P2025'));

      await expect(repository.delete(ID)).rejects.toThrow(CompanyNotFoundError);
    });

    it('rethrows unknown errors', async () => {
      const error = new Error('connection lost');
      company.delete.mockRejectedValue(error);

      await expect(repository.delete(ID)).rejects.toBe(error);
    });
  });
});
