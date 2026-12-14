import { describe, expect, it, vi } from 'vitest';
import type { IRefreshTokenGenerator } from '../../domain/refresh-token-generator.port.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { LogoutUseCase } from './logout.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';
const OTHER_USER_ID = 'e03843c5-1913-429f-9c46-574ecf64737f';

function createStoredToken(userId: string): RefreshToken {
  return RefreshToken.reconstitute({
    id: 'a03843c5-1913-429f-9c46-574ecf64737f',
    userId,
    tokenHash: 'stored-hash',
    expiresAt: new Date(Date.now() + 3_600_000),
    revokedAt: null,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-01T10:00:00.000Z'),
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
  const generator: IRefreshTokenGenerator = {
    generate: vi.fn(),
    hash: vi.fn(),
  };
  return { refreshRepo, generator };
}

describe('LogoutUseCase', () => {
  it('revokes the refresh token of the authenticated user', async () => {
    const { refreshRepo, generator } = createMocks();
    const stored = createStoredToken(USER_ID);
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(stored);
    vi.mocked(refreshRepo.revoke).mockImplementation((token) =>
      Promise.resolve(token),
    );
    const useCase = new LogoutUseCase(refreshRepo, generator);

    await useCase.execute({
      companyId: COMPANY_ID,
      userId: USER_ID,
      refreshToken: 'refresh-token',
    });

    expect(stored.isRevoked()).toBe(true);
    expect(refreshRepo.revoke).toHaveBeenCalledWith(stored);
  });

  it('does nothing for an unknown refresh token', async () => {
    const { refreshRepo, generator } = createMocks();
    vi.mocked(generator.hash).mockReturnValue('unknown-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(null);
    const useCase = new LogoutUseCase(refreshRepo, generator);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        userId: USER_ID,
        refreshToken: 'nope',
      }),
    ).resolves.toBeUndefined();

    expect(refreshRepo.revoke).not.toHaveBeenCalled();
  });

  it('does not revoke a refresh token of another user', async () => {
    const { refreshRepo, generator } = createMocks();
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(
      createStoredToken(OTHER_USER_ID),
    );
    const useCase = new LogoutUseCase(refreshRepo, generator);

    await useCase.execute({
      companyId: COMPANY_ID,
      userId: USER_ID,
      refreshToken: 'refresh-token',
    });

    expect(refreshRepo.revoke).not.toHaveBeenCalled();
  });
});
