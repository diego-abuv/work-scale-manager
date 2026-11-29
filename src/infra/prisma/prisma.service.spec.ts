import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const disconnect = vi.fn();
  const company = { findMany: vi.fn() };
  const clientOptions: Array<{ adapter: unknown }> = [];

  class PrismaPg {
    private static readonly instances: PrismaPg[] = [];

    constructor(readonly config: { connectionString: string }) {
      PrismaPg.instances.push(this);
    }

    static get all(): PrismaPg[] {
      return PrismaPg.instances;
    }

    static reset(): void {
      PrismaPg.instances.length = 0;
    }
  }

  class PrismaClient {
    company = company;
    $disconnect = disconnect;

    constructor(options: { adapter: unknown }) {
      clientOptions.push(options);
    }
  }

  return {
    clientOptions,
    company,
    disconnect,
    PrismaClient,
    PrismaPg,
  };
});

vi.mock('../../generated/prisma-global/index.js', () => ({
  PrismaClient: mocks.PrismaClient,
}));

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: mocks.PrismaPg,
}));

import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  const config = {
    get: vi.fn().mockReturnValue('postgresql://localhost/workscale'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.PrismaPg.reset();
    mocks.clientOptions.length = 0;
  });

  it('creates a prisma client with the configured adapter', () => {
    const service = new PrismaService(config as unknown as ConfigService);
    const adapter = mocks.PrismaPg.all[0];

    expect(config.get).toHaveBeenCalledWith('DATABASE_URL');
    expect(adapter?.config).toEqual({
      connectionString: 'postgresql://localhost/workscale',
    });
    expect(mocks.clientOptions[0]?.adapter).toBe(adapter);
    expect(service.company).toBe(mocks.company);
  });

  it('disconnects the client on module destroy', async () => {
    const service = new PrismaService(config as unknown as ConfigService);

    await service.onModuleDestroy();

    expect(mocks.disconnect).toHaveBeenCalledTimes(1);
  });
});
