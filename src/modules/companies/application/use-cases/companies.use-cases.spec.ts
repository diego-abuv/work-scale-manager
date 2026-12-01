import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import type { ICompanyRepository } from '../../domain/company.repository.port.js';
import {
  CompanyNotFoundError,
  CompanySlugTakenError,
} from '../../domain/errors/company.errors.js';
import { DeleteCompanyUseCase } from './delete-company.use-case.js';
import { GetCompanyByIdUseCase } from './get-company-by-id.use-case.js';
import { GetCompanyBySlugUseCase } from './get-company-by-slug.use-case.js';
import { ListCompaniesUseCase } from './list-companies.use-case.js';
import { CreateCompanyUseCase } from './create-company.use-case.js';
import { UpdateCompanyUseCase } from './update-company.use-case.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function createRepoMock(): ICompanyRepository {
  return {
    create: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn(),
    findBySlug: vi.fn(),
    update: vi.fn(),
    updateProvisioningState: vi.fn(),
    delete: vi.fn(),
  };
}

function createCompany(name = 'ACME', slug = 'acme'): Company {
  return Company.reconstitute({
    id: ID,
    name,
    slug,
    status: CompanyStatus.PENDING,
    provisionedAt: null,
    provisioningError: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
  });
}

describe('company use cases', () => {
  let repo: ICompanyRepository;

  beforeEach(() => {
    repo = createRepoMock();
  });

  describe('CreateCompanyUseCase', () => {
    it('creates a normalized entity with a generated uuid', async () => {
      const persisted = createCompany();
      vi.mocked(repo.create).mockResolvedValue(persisted);
      const useCase = new CreateCompanyUseCase(repo);

      const result = await useCase.execute({
        name: '  ACME  ',
        slug: '  ACME  ',
      });

      expect(result).toBe(persisted);
      const created = vi.mocked(repo.create).mock.calls[0]?.[0];
      expect(created).toBeInstanceOf(Company);
      expect(created?.id).toMatch(UUID_PATTERN);
      expect(created?.name).toBe('ACME');
      expect(created?.slug).toBe('acme');
      expect(created?.status).toBe(CompanyStatus.PENDING);
    });

    it('does not call the repository when the entity is invalid', async () => {
      const useCase = new CreateCompanyUseCase(repo);

      await expect(
        useCase.execute({ name: 'A', slug: 'acme' }),
      ).rejects.toThrow();

      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('UpdateCompanyUseCase', () => {
    it('loads, updates and persists the entity', async () => {
      const company = createCompany();
      const persisted = createCompany('New Name', 'new-slug');
      vi.mocked(repo.findById).mockResolvedValue(company);
      vi.mocked(repo.update).mockResolvedValue(persisted);
      const useCase = new UpdateCompanyUseCase(repo);

      const result = await useCase.execute({
        id: ID,
        name: '  New Name  ',
        slug: '  NEW-SLUG  ',
      });

      expect(repo.findById).toHaveBeenCalledWith(ID);
      expect(repo.update).toHaveBeenCalledWith(company);
      expect(result).toBe(persisted);
      expect(company.name).toBe('New Name');
      expect(company.slug).toBe('new-slug');
    });

    it('throws CompanyNotFoundError when the company does not exist', async () => {
      vi.mocked(repo.findById).mockResolvedValue(null);
      const useCase = new UpdateCompanyUseCase(repo);

      await expect(useCase.execute({ id: ID, name: 'New' })).rejects.toThrow(
        CompanyNotFoundError,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('rejects an update without fields', async () => {
      vi.mocked(repo.findById).mockResolvedValue(createCompany());
      const useCase = new UpdateCompanyUseCase(repo);

      await expect(useCase.execute({ id: ID })).rejects.toThrow();
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('propagates slug conflicts from the repository', async () => {
      vi.mocked(repo.findById).mockResolvedValue(createCompany());
      vi.mocked(repo.update).mockRejectedValue(new CompanySlugTakenError());
      const useCase = new UpdateCompanyUseCase(repo);

      await expect(useCase.execute({ id: ID, slug: 'taken' })).rejects.toThrow(
        CompanySlugTakenError,
      );
    });
  });

  describe('DeleteCompanyUseCase', () => {
    it('deletes by id without a previous read', async () => {
      vi.mocked(repo.delete).mockResolvedValue();
      const useCase = new DeleteCompanyUseCase(repo);

      await useCase.execute(ID);

      expect(repo.delete).toHaveBeenCalledWith(ID);
      expect(repo.findById).not.toHaveBeenCalled();
    });

    it('propagates CompanyNotFoundError from the repository', async () => {
      vi.mocked(repo.delete).mockRejectedValue(new CompanyNotFoundError());
      const useCase = new DeleteCompanyUseCase(repo);

      await expect(useCase.execute(ID)).rejects.toThrow(CompanyNotFoundError);
    });
  });

  describe('ListCompaniesUseCase', () => {
    it('returns the repository result', async () => {
      const companies = [createCompany()];
      vi.mocked(repo.findAll).mockResolvedValue(companies);
      const useCase = new ListCompaniesUseCase(repo);

      await expect(useCase.execute()).resolves.toBe(companies);
      expect(repo.findAll).toHaveBeenCalledWith();
    });
  });

  describe('GetCompanyByIdUseCase', () => {
    it('returns the company when found', async () => {
      const company = createCompany();
      vi.mocked(repo.findById).mockResolvedValue(company);
      const useCase = new GetCompanyByIdUseCase(repo);

      await expect(useCase.execute(ID)).resolves.toBe(company);
      expect(repo.findById).toHaveBeenCalledWith(ID);
    });

    it('returns null when not found', async () => {
      vi.mocked(repo.findById).mockResolvedValue(null);
      const useCase = new GetCompanyByIdUseCase(repo);

      await expect(useCase.execute(ID)).resolves.toBeNull();
    });
  });

  describe('GetCompanyBySlugUseCase', () => {
    it('returns the company when found', async () => {
      const company = createCompany();
      vi.mocked(repo.findBySlug).mockResolvedValue(company);
      const useCase = new GetCompanyBySlugUseCase(repo);

      await expect(useCase.execute('acme')).resolves.toBe(company);
      expect(repo.findBySlug).toHaveBeenCalledWith('acme');
    });

    it('returns null when not found', async () => {
      vi.mocked(repo.findBySlug).mockResolvedValue(null);
      const useCase = new GetCompanyBySlugUseCase(repo);

      await expect(useCase.execute('unknown')).resolves.toBeNull();
    });
  });
});
