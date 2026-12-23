import { describe, expect, it, vi } from 'vitest';
import type { RefreshToken as PrismaRefreshToken } from '../../../../generated/prisma-tenant/index.js';
import type { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import { PrismaRefreshTokenRepository } from './prisma-refresh-token.repository.js';

function createRecord(): PrismaRefreshToken {
  return {
    id: 'd03843c5-1913-429f-9c46-574ecf64737f',
    tokenHash: 'a'.repeat(64),
    userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
    expiresAt: new Date('2026-12-16T19:00:00.000Z'),
    revokedAt: null,
    createdAt: new Date('2026-12-09T19:00:00.000Z'),
    updatedAt: new Date('2026-12-09T19:00:00.000Z'),
  };
}

function createRepository() {
  const refreshTokenClient = {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  };
  const transaction = vi.fn(
    async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({ refreshToken: refreshTokenClient }),
  );
  const tenantPrisma = {
    client: { refreshToken: refreshTokenClient, $transaction: transaction },
  } as unknown as TenantPrismaService;
  return {
    repo: new PrismaRefreshTokenRepository(tenantPrisma),
    refreshTokenClient,
    transaction,
  };
}

function createToken(): RefreshToken {
  return RefreshToken.reconstitute({
    ...createRecord(),
    createdAt: new Date('2026-12-09T19:00:00.000Z'),
    updatedAt: new Date('2026-12-09T19:00:00.000Z'),
  });
}

describe('PrismaRefreshTokenRepository', () => {
  it('finds a refresh token by hash in the tenant schema', async () => {
    const { repo, refreshTokenClient } = createRepository();
    vi.mocked(refreshTokenClient.findUnique).mockResolvedValue(createRecord());

    const found = await repo.findByTokenHash('a'.repeat(64));

    expect(found).toBeInstanceOf(RefreshToken);
    expect(refreshTokenClient.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: 'a'.repeat(64) },
    });
  });

  it('returns null when the hash is not found', async () => {
    const { repo, refreshTokenClient } = createRepository();
    vi.mocked(refreshTokenClient.findUnique).mockResolvedValue(null);

    await expect(repo.findByTokenHash('b'.repeat(64))).resolves.toBeNull();
  });

  it('creates a refresh token in the tenant schema', async () => {
    const { repo, refreshTokenClient } = createRepository();
    vi.mocked(refreshTokenClient.create).mockResolvedValue(createRecord());

    const created = await repo.create(createToken());

    expect(created).toBeInstanceOf(RefreshToken);
    expect(refreshTokenClient.create).toHaveBeenCalledWith({
      data: {
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
        tokenHash: 'a'.repeat(64),
        expiresAt: new Date('2026-12-16T19:00:00.000Z'),
        revokedAt: null,
      },
    });
  });

  it('revokes a refresh token in the tenant schema', async () => {
    const { repo, refreshTokenClient } = createRepository();
    const revokedAt = new Date('2026-12-10T10:00:00.000Z');
    const token = createToken();
    token.revoke(revokedAt);
    vi.mocked(refreshTokenClient.update).mockResolvedValue({
      ...createRecord(),
      revokedAt,
    });

    const revoked = await repo.revoke(token);

    expect(revoked.isRevoked()).toBe(true);
    expect(refreshTokenClient.update).toHaveBeenCalledWith({
      where: { id: 'd03843c5-1913-429f-9c46-574ecf64737f' },
      data: { revokedAt },
    });
  });

  it('rotates atomically when the current token is still active', async () => {
    const { repo, refreshTokenClient, transaction } = createRepository();
    const current = createToken();
    current.revoke(new Date('2026-12-10T10:00:00.000Z'));
    const replacement = RefreshToken.create({
      id: 'f03843c5-1913-429f-9c46-574ecf64737f',
      userId: current.userId,
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    vi.mocked(refreshTokenClient.updateMany).mockResolvedValue({ count: 1 });
    vi.mocked(refreshTokenClient.create).mockResolvedValue(createRecord());

    await expect(repo.rotate(current, replacement)).resolves.toBe(true);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(refreshTokenClient.updateMany).toHaveBeenCalledWith({
      where: { id: current.id, revokedAt: null },
      data: { revokedAt: current.revokedAt },
    });
    expect(refreshTokenClient.create).toHaveBeenCalledTimes(1);
  });

  it('does not create a replacement when the token was already revoked', async () => {
    const { repo, refreshTokenClient } = createRepository();
    const current = createToken();
    current.revoke();
    vi.mocked(refreshTokenClient.updateMany).mockResolvedValue({ count: 0 });

    await expect(repo.rotate(current, createToken())).resolves.toBe(false);

    expect(refreshTokenClient.create).not.toHaveBeenCalled();
  });

  it('deletes expired or long-revoked tokens before the cutoff', async () => {
    const { repo, refreshTokenClient } = createRepository();
    const cutoff = new Date('2026-11-12T00:00:00.000Z');
    vi.mocked(refreshTokenClient.deleteMany).mockResolvedValue({ count: 4 });

    await expect(repo.deleteStale(cutoff)).resolves.toBe(4);

    expect(refreshTokenClient.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }],
      },
    });
  });
});
