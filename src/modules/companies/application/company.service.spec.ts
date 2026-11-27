import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CompanyService } from './company.service.js';
import type { ICompanyRepository } from '../domain/company.repository.port.js';
import { Company } from '../domain/company.entity.js';
import { CompanyNotFoundError } from '../domain/errors/company.errors.js';
import { CompanySlugTakenError } from '../domain/errors/company.errors.js';

function createRepoMock(): ICompanyRepository {
  const create = vi.fn();
  const findById = vi.fn();
  const findBySlug = vi.fn();
  const findAll = vi.fn();
  const update = vi.fn();
  const deleteFn = vi.fn();

  return {
    create,
    findById,
    findBySlug,
    findAll,
    update,
    delete: deleteFn,
  };
}

describe('CompanyService', () => {
  let mockRepo: ICompanyRepository;
  let service: CompanyService;

  beforeEach(() => {
    mockRepo = createRepoMock();
    service = new CompanyService(mockRepo);
  });

  describe('create', () => {
    it('should create and return a company', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.create).mockResolvedValue(company);

      const result = await service.create({ name: 'ACME', slug: 'acme' });

      expect(result?.slug).toBe('acme');
      expect(mockRepo.create).toHaveBeenCalled();
    });

    it('should throw CompanySlugTakenError when slug already exists', async () => {
      const error = new CompanySlugTakenError();
      vi.mocked(mockRepo.create).mockRejectedValue(error);

      await expect(
        service.create({ name: 'ACME', slug: 'acme' }),
      ).rejects.toThrow(CompanySlugTakenError);
    });
  });

  describe('findAll', () => {
    it('should return all companies', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findAll).mockResolvedValue([company]);

      const result = await service.findAll();

      expect(result[0]?.slug).toBe('acme');
      expect(mockRepo.findAll).toHaveBeenCalled();
    });

    it('should return empty array when no companies', async () => {
      vi.mocked(mockRepo.findAll).mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findBySlug', () => {
    it('should find a company by slug', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findBySlug).mockResolvedValue(company);

      const result = await service.findBySlug('acme');

      expect(result?.slug).toBe('acme');
      expect(mockRepo.findBySlug).toHaveBeenCalledWith('acme');
    });

    it('should return null when not found', async () => {
      vi.mocked(mockRepo.findBySlug).mockResolvedValue(null);

      const result = await service.findBySlug('unknown');

      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('should find a company by id', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);

      const result = await service.findById('uuid-1');

      expect(result?.slug).toBe('acme');
      expect(mockRepo.findById).toHaveBeenCalledWith('uuid-1');
    });

    it('should return null when not found', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValue(null);

      const result = await service.findById('uuid-1');

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update a company', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.update).mockResolvedValue(company);

      const result = await service.update('uuid-1', {
        name: 'ACME Updated',
        slug: 'acme-updated',
      });

      expect(result?.slug).toBe('acme-updated');
      expect(mockRepo.findById).toHaveBeenCalledWith('uuid-1');
      expect(mockRepo.update).toHaveBeenCalled();
    });

    it('should throw CompanyNotFoundError when company does not exist', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValue(null);

      await expect(
        service.update('uuid-1', { name: 'New Name' }),
      ).rejects.toThrow(CompanyNotFoundError);

      expect(mockRepo.findById).toHaveBeenCalledWith('uuid-1');
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('should throw CompanySlugTakenError when slug conflicts', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.update).mockRejectedValue(new CompanySlugTakenError());

      await expect(
        service.update('uuid-1', { slug: 'taken-slug' }),
      ).rejects.toThrow(CompanySlugTakenError);
    });

    it('should partially update only name', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.update).mockResolvedValue(company);

      const result = await service.update('uuid-1', { name: 'New Name' });

      expect(result?.name).toBe('New Name');
      expect(result?.slug).toBe('acme');
    });

    it('should partially update only slug', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.update).mockResolvedValue(company);

      const result = await service.update('uuid-1', { slug: 'new-slug' });

      expect(result?.name).toBe('ACME');
      expect(result?.slug).toBe('new-slug');
    });
  });

  describe('delete', () => {
    it('should delete a company', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.delete).mockResolvedValue();

      await service.delete('uuid-1');

      expect(mockRepo.findById).toHaveBeenCalledWith('uuid-1');
      expect(mockRepo.delete).toHaveBeenCalledWith('uuid-1');
    });

    it('should throw CompanyNotFoundError when company does not exist', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValue(null);

      await expect(service.delete('uuid-1')).rejects.toThrow(
        CompanyNotFoundError,
      );

      expect(mockRepo.findById).toHaveBeenCalledWith('uuid-1');
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('error mapping integration', () => {
    it('should propagate CompanyNotFoundError from repo findById', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValue(null);

      await expect(service.findById('uuid-1')).resolves.toBeNull();
      await expect(service.update('uuid-1', {})).rejects.toThrow(
        CompanyNotFoundError,
      );
      await expect(service.delete('uuid-1')).rejects.toThrow(
        CompanyNotFoundError,
      );
    });

    it('should propagate CompanySlugTakenError from repo create', async () => {
      vi.mocked(mockRepo.create).mockRejectedValue(new CompanySlugTakenError());

      await expect(
        service.create({ name: 'ACME', slug: 'acme' }),
      ).rejects.toThrow(CompanySlugTakenError);
    });

    it('should propagate CompanySlugTakenError from repo update', async () => {
      const company = new Company('ACME', 'acme');
      company.id = 'uuid-1';
      vi.mocked(mockRepo.findById).mockResolvedValue(company);
      vi.mocked(mockRepo.update).mockRejectedValue(new CompanySlugTakenError());

      await expect(service.update('uuid-1', { slug: 'taken' })).rejects.toThrow(
        CompanySlugTakenError,
      );
    });
  });
});
