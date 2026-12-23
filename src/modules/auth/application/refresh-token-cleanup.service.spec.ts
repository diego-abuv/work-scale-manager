import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../shared/logger/logger.service.js';
import {
  Company,
  CompanyStatus,
} from '../../companies/domain/company.entity.js';
import type { ICompanyRepository } from '../../companies/domain/company.repository.port.js';
import type { IRefreshTokenRepository } from '../domain/refresh-token.repository.port.js';
import type { TenantReprovisionOnBootService } from '../../companies/application/tenant-reprovision-on-boot.service.js';
import { RefreshTokenCleanupService } from './refresh-token-cleanup.service.js';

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
  const refreshRepo: IRefreshTokenRepository = {
    findByTokenHash: vi.fn(),
    create: vi.fn(),
    revoke: vi.fn(),
    revokeAllForUser: vi.fn(),
    rotate: vi.fn(),
    deleteStale: vi.fn(),
  };
  const companyRepo: ICompanyRepository = {
    create: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn(),
    findBySlug: vi.fn(),
    update: vi.fn(),
    updateProvisioningState: vi.fn(),
    delete: vi.fn(),
  };
  const config = {
    get: vi.fn((key: string): number =>
      key === 'REFRESH_TOKEN_RETENTION_DAYS' ? 30 : 24,
    ),
  };
  const logger = { log: vi.fn(), error: vi.fn() };
  const reprovisionOnBoot = {
    whenComplete: vi.fn().mockResolvedValue(undefined),
  };
  const service = new RefreshTokenCleanupService(
    refreshRepo,
    companyRepo,
    config as unknown as ConfigService,
    logger as unknown as LoggerService,
    reprovisionOnBoot as unknown as TenantReprovisionOnBootService,
  );
  return {
    refreshRepo,
    companyRepo,
    config,
    logger,
    reprovisionOnBoot,
    service,
  };
}

const ACTIVE_1 = 'c03843c5-1913-429f-9c46-574ecf64737f';
const ACTIVE_2 = 'd03843c5-1913-429f-9c46-574ecf64737f';
const FAILED = 'e03843c5-1913-429f-9c46-574ecf64737f';

describe('RefreshTokenCleanupService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('deletes stale tokens only in ACTIVE tenants with the retention cutoff', async () => {
    const { refreshRepo, companyRepo, service } = createMocks();
    vi.mocked(companyRepo.findAll).mockResolvedValue([
      company(ACTIVE_1, CompanyStatus.ACTIVE),
      company(FAILED, CompanyStatus.FAILED),
    ]);
    vi.mocked(refreshRepo.deleteStale).mockResolvedValue(3);
    const now = new Date('2026-12-12T00:00:00.000Z');

    await service.runOnce(now);

    expect(refreshRepo.deleteStale).toHaveBeenCalledTimes(1);
    expect(refreshRepo.deleteStale).toHaveBeenCalledWith(
      new Date('2026-11-12T00:00:00.000Z'),
    );
  });

  it('continues with the next tenant when one cleanup fails', async () => {
    const { refreshRepo, companyRepo, logger, service } = createMocks();
    vi.mocked(companyRepo.findAll).mockResolvedValue([
      company(ACTIVE_1, CompanyStatus.ACTIVE),
      company(ACTIVE_2, CompanyStatus.ACTIVE),
    ]);
    vi.mocked(refreshRepo.deleteStale)
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(1);

    await expect(service.runOnce()).resolves.toBeUndefined();

    expect(refreshRepo.deleteStale).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('does not schedule anything when the interval is zero', () => {
    const { config, companyRepo, service } = createMocks();
    config.get.mockReturnValue(0);

    service.onApplicationBootstrap();

    expect(companyRepo.findAll).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it('waits for boot reprovisioning before the first cleanup', async () => {
    const { companyRepo, reprovisionOnBoot, service } = createMocks();
    vi.mocked(companyRepo.findAll).mockResolvedValue([]);
    let resolveReprovision!: () => void;
    reprovisionOnBoot.whenComplete.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveReprovision = resolve;
      }),
    );

    service.onApplicationBootstrap();
    await Promise.resolve();

    expect(companyRepo.findAll).not.toHaveBeenCalled();

    resolveReprovision();
    await vi.waitFor(() => {
      expect(companyRepo.findAll).toHaveBeenCalledTimes(1);
    });

    service.onModuleDestroy();
  });

  it('runs on boot and on the configured interval', async () => {
    vi.useFakeTimers();
    const { companyRepo, service } = createMocks();
    vi.mocked(companyRepo.findAll).mockResolvedValue([]);

    service.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(0);
    expect(companyRepo.findAll).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(companyRepo.findAll).toHaveBeenCalledTimes(2);

    service.onModuleDestroy();
  });
});
