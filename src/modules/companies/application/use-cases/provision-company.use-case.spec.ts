import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import type { ICompanyRepository } from '../../domain/company.repository.port.js';
import {
  CompanyNotFoundError,
  CompanyProvisioningFailedError,
} from '../../domain/errors/company.errors.js';
import type { ITenantProvisioner } from '../../domain/tenant-provisioner.port.js';
import { ProvisionCompanyUseCase } from './provision-company.use-case.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');

function companyWithStatus(status: CompanyStatus): Company {
  return Company.reconstitute({
    id: ID,
    name: 'ACME',
    slug: 'acme',
    status,
    provisionedAt: status === CompanyStatus.ACTIVE ? UPDATED_AT : null,
    provisioningError:
      status === CompanyStatus.FAILED ? 'previous failure' : null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
  });
}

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

function createProvisionerMock(): ITenantProvisioner {
  return { provision: vi.fn() };
}

describe('ProvisionCompanyUseCase', () => {
  let repo: ICompanyRepository;
  let provisioner: ITenantProvisioner;
  let useCase: ProvisionCompanyUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-01T10:00:00.000Z'));
    repo = createRepoMock();
    provisioner = createProvisionerMock();
    useCase = new ProvisionCompanyUseCase(repo, provisioner);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('provisions a pending company and marks it active', async () => {
    const company = companyWithStatus(CompanyStatus.PENDING);
    const persisted = companyWithStatus(CompanyStatus.ACTIVE);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(persisted);

    const result = await useCase.execute(ID);

    expect(repo.findById).toHaveBeenCalledWith(ID);
    expect(provisioner.provision).toHaveBeenCalledWith(
      TenantSchema.fromCompanyId(ID),
    );
    expect(company.status).toBe(CompanyStatus.ACTIVE);
    expect(company.provisionedAt).toEqual(new Date('2026-02-01T10:00:00.000Z'));
    expect(company.provisioningError).toBeNull();
    expect(repo.updateProvisioningState).toHaveBeenCalledWith(company);
    expect(result).toBe(persisted);
  });

  it('retries a failed company', async () => {
    const company = companyWithStatus(CompanyStatus.FAILED);
    const persisted = companyWithStatus(CompanyStatus.ACTIVE);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(persisted);

    const result = await useCase.execute(ID);

    expect(provisioner.provision).toHaveBeenCalledOnce();
    expect(company.status).toBe(CompanyStatus.ACTIVE);
    expect(result).toBe(persisted);
  });

  it('reprovisions an active company to apply pending migrations', async () => {
    const company = companyWithStatus(CompanyStatus.ACTIVE);
    const persisted = companyWithStatus(CompanyStatus.ACTIVE);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(persisted);

    const result = await useCase.execute(ID);

    expect(provisioner.provision).toHaveBeenCalledWith(
      TenantSchema.fromCompanyId(ID),
    );
    expect(company.status).toBe(CompanyStatus.ACTIVE);
    expect(company.provisionedAt).toEqual(UPDATED_AT);
    expect(company.provisioningError).toBeNull();
    expect(repo.updateProvisioningState).toHaveBeenCalledWith(company);
    expect(result).toBe(persisted);
  });

  it('throws CompanyNotFoundError when the company does not exist', async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(useCase.execute(ID)).rejects.toThrow(CompanyNotFoundError);
    expect(provisioner.provision).not.toHaveBeenCalled();
  });

  it('marks the company failed and rethrows a provisioning error', async () => {
    const company = companyWithStatus(CompanyStatus.PENDING);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(provisioner.provision).mockRejectedValue(
      new Error('migration failed'),
    );
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(company);

    await expect(useCase.execute(ID)).rejects.toThrow(
      CompanyProvisioningFailedError,
    );

    expect(company.status).toBe(CompanyStatus.FAILED);
    expect(company.provisioningError).toBe('migration failed');
    expect(company.provisionedAt).toBeNull();
    expect(repo.updateProvisioningState).toHaveBeenCalledWith(company);
  });

  it('uses a non-Error rejection as the failure reason', async () => {
    const company = companyWithStatus(CompanyStatus.PENDING);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(provisioner.provision).mockRejectedValue('migration failed');
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(company);

    await expect(useCase.execute(ID)).rejects.toThrow(
      CompanyProvisioningFailedError,
    );

    expect(company.provisioningError).toBe('migration failed');
  });

  it('does not mask the provisioning error when persisting the failure fails', async () => {
    const company = companyWithStatus(CompanyStatus.PENDING);
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(provisioner.provision).mockRejectedValue(
      new Error('migration failed'),
    );
    vi.mocked(repo.updateProvisioningState).mockRejectedValue(
      new Error('database unavailable'),
    );

    await expect(useCase.execute(ID)).rejects.toThrow(
      CompanyProvisioningFailedError,
    );
  });

  it('marks the company failed when the uuid cannot derive a schema', async () => {
    const company = Company.reconstitute({
      id: 'invalid',
      name: 'ACME',
      slug: 'acme',
      status: CompanyStatus.PENDING,
      provisionedAt: null,
      provisioningError: null,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });
    vi.mocked(repo.findById).mockResolvedValue(company);
    vi.mocked(repo.updateProvisioningState).mockResolvedValue(company);

    await expect(useCase.execute('invalid')).rejects.toThrow(
      CompanyProvisioningFailedError,
    );
    expect(company.status).toBe(CompanyStatus.FAILED);
    expect(company.provisioningError).toContain('valid UUID');
  });
});
