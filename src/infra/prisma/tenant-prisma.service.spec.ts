import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const adapters: Array<{ connection: unknown; options: unknown }> = [];
  const clients: Array<{ $disconnect: ReturnType<typeof vi.fn> }> = [];

  class PrismaPg {
    constructor(connection: unknown, options: unknown) {
      adapters.push({ connection, options });
    }
  }

  class PrismaClient {
    $disconnect = vi.fn().mockResolvedValue(undefined);

    constructor() {
      clients.push(this);
    }
  }

  return { adapters, clients, PrismaClient, PrismaPg };
});

vi.mock('../../generated/prisma-tenant/index.js', () => ({
  PrismaClient: mocks.PrismaClient,
}));

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: mocks.PrismaPg,
}));

import { TenantPrismaService } from './tenant-prisma.service.js';
import { TenantContext } from '../../shared/tenant/tenant.context.js';
import { InvalidTenantSchemaError } from '../../shared/tenant/tenant.errors.js';

const config = {
  get: vi.fn((key: string): number | string =>
    key === 'TENANT_POOL_MAX' || key === 'TENANT_CLIENT_CACHE_MAX'
      ? 5
      : 'postgresql://localhost/workscale',
  ),
};

function companyId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

describe('TenantPrismaService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.adapters.length = 0;
    mocks.clients.length = 0;
    config.get.mockImplementation((key: string): number | string =>
      key === 'TENANT_POOL_MAX' || key === 'TENANT_CLIENT_CACHE_MAX'
        ? 5
        : 'postgresql://localhost/workscale',
    );
  });

  it('requires an active tenant context', () => {
    const service = new TenantPrismaService(config as unknown as ConfigService);

    expect(() => service.client).toThrow('Tenant context is not available');
  });

  it('rejects an invalid company id before creating a client', () => {
    const service = new TenantPrismaService(config as unknown as ConfigService);

    expect(() =>
      TenantContext.run({ companyId: 'not-a-uuid' }, () => service.client),
    ).toThrow(InvalidTenantSchemaError);
    expect(mocks.clients).toHaveLength(0);
  });

  it('creates and reuses one client for each tenant schema', () => {
    const service = new TenantPrismaService(config as unknown as ConfigService);

    const first = TenantContext.run(
      { companyId: companyId(1) },
      () => service.client,
    );
    const firstAgain = TenantContext.run(
      { companyId: companyId(1) },
      () => service.client,
    );
    const second = TenantContext.run(
      { companyId: companyId(2) },
      () => service.client,
    );

    expect(firstAgain).toBe(first);
    expect(second).not.toBe(first);
    expect(mocks.clients).toHaveLength(2);
    expect(mocks.adapters.map(({ options }) => options)).toEqual([
      { schema: 'tenant_00000000000040008000000000000001' },
      { schema: 'tenant_00000000000040008000000000000002' },
    ]);
    expect(config.get).toHaveBeenCalledWith('DATABASE_URL');
    expect(mocks.adapters[0]?.connection).toEqual({
      connectionString: 'postgresql://localhost/workscale',
      max: 5,
    });
  });

  it('uses the configured pool size for each tenant', () => {
    config.get.mockImplementation((key: string): number | string =>
      key === 'TENANT_POOL_MAX'
        ? 2
        : key === 'TENANT_CLIENT_CACHE_MAX'
          ? 5
          : 'postgresql://localhost/workscale',
    );
    const service = new TenantPrismaService(config as unknown as ConfigService);

    TenantContext.run({ companyId: companyId(1) }, () => service.client);

    expect(mocks.adapters[0]?.connection).toEqual({
      connectionString: 'postgresql://localhost/workscale',
      max: 2,
    });
  });

  it('disconnects the least recently used client when the cache is full', async () => {
    const service = new TenantPrismaService(config as unknown as ConfigService);

    for (let index = 1; index <= 5; index += 1) {
      TenantContext.run({ companyId: companyId(index) }, () => service.client);
    }

    TenantContext.run({ companyId: companyId(1) }, () => service.client);
    TenantContext.run({ companyId: companyId(6) }, () => service.client);

    await Promise.resolve();

    expect(mocks.clients).toHaveLength(6);
    expect(mocks.clients[0]?.$disconnect).not.toHaveBeenCalled();
    expect(mocks.clients[1]?.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('disconnects all cached clients when the module is destroyed', async () => {
    const service = new TenantPrismaService(config as unknown as ConfigService);

    TenantContext.run({ companyId: companyId(1) }, () => service.client);
    TenantContext.run({ companyId: companyId(2) }, () => service.client);

    await service.onModuleDestroy();

    expect(mocks.clients).toHaveLength(2);
    expect(mocks.clients[0]?.$disconnect).toHaveBeenCalledTimes(1);
    expect(mocks.clients[1]?.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('waits for pending disconnects during module destruction', async () => {
    let resolveDisconnect!: () => void;
    const disconnectPromise = new Promise<void>((resolve) => {
      resolveDisconnect = resolve;
    });
    const service = new TenantPrismaService(config as unknown as ConfigService);

    TenantContext.run({ companyId: companyId(1) }, () => service.client);
    mocks.clients[0].$disconnect.mockReturnValue(disconnectPromise);

    let destroyed = false;
    const destroyPromise = service.onModuleDestroy().then(() => {
      destroyed = true;
    });

    await Promise.resolve();
    expect(destroyed).toBe(false);

    resolveDisconnect();
    await destroyPromise;

    expect(destroyed).toBe(true);
  });
});
