import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../shared/logger/logger.service.js';
import { Company, CompanyStatus } from '../domain/company.entity.js';
import type { ICompanyRepository } from '../domain/company.repository.port.js';
import type { ITenantProvisioner } from '../domain/tenant-provisioner.port.js';
import { TenantReprovisionOnBootService } from './tenant-reprovision-on-boot.service.js';

function company(id: string, status: CompanyStatus): Company {
  return Company.reconstitute({
    id,
    name: 'Acme',
    slug: `acme-${id.slice(0, 4)}`,
    status,
    provisionedAt: status === CompanyStatus.ACTIVE ? new Date() : null,
    provisioningError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

function createMocks() {
  const repo: ICompanyRepository = {
    create: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn(),
    findBySlug: vi.fn(),
    update: vi.fn(),
    updateProvisioningState: vi.fn(),
    delete: vi.fn(),
  };
  const provisioner: ITenantProvisioner = { provision: vi.fn() };
  const config = { get: vi.fn().mockReturnValue(true) };
  const logger = { log: vi.fn(), error: vi.fn() };
  const service = new TenantReprovisionOnBootService(
    repo,
    provisioner,
    config as unknown as ConfigService,
    logger as unknown as LoggerService,
  );
  return { repo, provisioner, config, logger, service };
}

const ACTIVE_1 = 'c03843c5-1913-429f-9c46-574ecf64737f';
const ACTIVE_2 = 'd03843c5-1913-429f-9c46-574ecf64737f';
const PENDING = 'e03843c5-1913-429f-9c46-574ecf64737f';

describe('TenantReprovisionOnBootService', () => {
  it('reprovisions only ACTIVE companies', async () => {
    const { repo, provisioner, service } = createMocks();
    vi.mocked(repo.findAll).mockResolvedValue([
      company(ACTIVE_1, CompanyStatus.ACTIVE),
      company(PENDING, CompanyStatus.PENDING),
    ]);
    vi.mocked(provisioner.provision).mockResolvedValue(undefined);

    service.onApplicationBootstrap();
    await service.whenComplete();

    expect(provisioner.provision).toHaveBeenCalledTimes(1);
    expect(vi.mocked(provisioner.provision).mock.calls[0]?.[0].name).toBe(
      'tenant_c03843c51913429f9c46574ecf64737f',
    );
  });

  it('continues with the next company when one fails', async () => {
    const { repo, provisioner, logger, service } = createMocks();
    vi.mocked(repo.findAll).mockResolvedValue([
      company(ACTIVE_1, CompanyStatus.ACTIVE),
      company(ACTIVE_2, CompanyStatus.ACTIVE),
    ]);
    vi.mocked(provisioner.provision)
      .mockRejectedValueOnce(new Error('migration failed'))
      .mockResolvedValueOnce(undefined);

    service.onApplicationBootstrap();
    await expect(service.whenComplete()).resolves.toBeUndefined();

    expect(provisioner.provision).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('does not throw when listing companies fails', async () => {
    const { repo, provisioner, logger, service } = createMocks();
    vi.mocked(repo.findAll).mockRejectedValue(new Error('db down'));

    service.onApplicationBootstrap();
    await expect(service.whenComplete()).resolves.toBeUndefined();

    expect(provisioner.provision).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('does not block bootstrap while provisioning is pending', async () => {
    const { repo, provisioner, service } = createMocks();
    vi.mocked(repo.findAll).mockResolvedValue([
      company(ACTIVE_1, CompanyStatus.ACTIVE),
    ]);
    let resolveProvision!: () => void;
    vi.mocked(provisioner.provision).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveProvision = resolve;
      }),
    );

    service.onApplicationBootstrap();
    await Promise.resolve();
    await Promise.resolve();

    expect(provisioner.provision).toHaveBeenCalledTimes(1);

    resolveProvision();
    await service.whenComplete();
  });

  it('does nothing when disabled by env', async () => {
    const { repo, config, service } = createMocks();
    config.get.mockReturnValue(false);

    service.onApplicationBootstrap();
    await service.whenComplete();

    expect(repo.findAll).not.toHaveBeenCalled();
  });
});
