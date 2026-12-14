import { describe, expect, it, vi } from 'vitest';
import {
  InvalidRefreshTokenError,
  RefreshTokenRevokedError,
} from '../../domain/errors/auth.errors.js';
import type { IRefreshTokenGenerator } from '../../domain/refresh-token-generator.port.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import type { ITokenIssuer } from '../../domain/token-issuer.port.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { RefreshTokenUseCase } from './refresh-token.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function createUser(): User {
  return User.reconstitute({
    id: USER_ID,
    email: 'ana@acme.com',
    passwordHash: 'hash',
    role: 'HR',
    employeeId: null,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  });
}

function createStoredToken(overrides: { expiresAt?: Date } = {}): RefreshToken {
  return RefreshToken.reconstitute({
    id: 'a03843c5-1913-429f-9c46-574ecf64737f',
    userId: USER_ID,
    tokenHash: 'stored-hash',
    expiresAt: overrides.expiresAt ?? new Date(Date.now() + 3_600_000),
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
  const userRepo: IUserRepository = {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findAll: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    create: vi.fn(),
  };
  const issuer: ITokenIssuer = { sign: vi.fn() };
  const generator: IRefreshTokenGenerator = {
    generate: vi.fn(),
    hash: vi.fn(),
  };
  return { refreshRepo, userRepo, issuer, generator };
}

describe('RefreshTokenUseCase', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    const stored = createStoredToken();
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(stored);
    vi.mocked(userRepo.findById).mockResolvedValue(createUser());
    vi.mocked(generator.generate).mockReturnValue({
      token: 'new-refresh-token',
      tokenHash: 'new-hash',
    });
    vi.mocked(issuer.sign).mockResolvedValue('new-access-token');
    vi.mocked(refreshRepo.rotate).mockResolvedValue(true);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      refreshToken: 'old-refresh-token',
    });

    expect(result).toEqual({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    });
    expect(stored.isRevoked()).toBe(true);
    expect(refreshRepo.rotate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(refreshRepo.rotate).mock.calls[0]?.[0]).toBe(stored);
    const created = vi.mocked(refreshRepo.rotate).mock.calls[0]?.[1];
    expect(created?.tokenHash).toBe('new-hash');
    expect(created?.userId).toBe(USER_ID);
    expect(created?.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects an unknown refresh token', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    vi.mocked(generator.hash).mockReturnValue('unknown-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(null);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'nope' }),
    ).rejects.toBeInstanceOf(InvalidRefreshTokenError);

    expect(issuer.sign).not.toHaveBeenCalled();
    expect(refreshRepo.create).not.toHaveBeenCalled();
  });

  it('rejects an expired refresh token', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    const stored = createStoredToken({
      expiresAt: new Date(Date.now() - 1000),
    });
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(stored);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
    ).rejects.toBeInstanceOf(InvalidRefreshTokenError);

    expect(issuer.sign).not.toHaveBeenCalled();
  });

  it('revokes every session when a revoked token is reused', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    const stored = createStoredToken();
    stored.revoke();
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(stored);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
    ).rejects.toBeInstanceOf(RefreshTokenRevokedError);

    expect(issuer.sign).not.toHaveBeenCalled();
    expect(refreshRepo.revokeAllForUser).toHaveBeenCalledWith(USER_ID);
  });

  it('revokes every session when rotation loses a concurrent race', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    const stored = createStoredToken();
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(stored);
    vi.mocked(userRepo.findById).mockResolvedValue(createUser());
    vi.mocked(generator.generate).mockReturnValue({
      token: 'new-refresh-token',
      tokenHash: 'new-hash',
    });
    vi.mocked(refreshRepo.rotate).mockResolvedValue(false);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
    ).rejects.toBeInstanceOf(RefreshTokenRevokedError);

    expect(refreshRepo.revokeAllForUser).toHaveBeenCalledWith(USER_ID);
    expect(issuer.sign).not.toHaveBeenCalled();
  });

  it.each(['P2021', 'P2022'])(
    'rejects with the generic error when the tenant schema is outdated (%s)',
    async (code) => {
      const { refreshRepo, userRepo, issuer, generator } = createMocks();
      vi.mocked(generator.hash).mockReturnValue('stored-hash');
      vi.mocked(refreshRepo.findByTokenHash).mockRejectedValue({ code });
      const useCase = new RefreshTokenUseCase(
        refreshRepo,
        userRepo,
        issuer,
        generator,
        SEVEN_DAYS_MS,
      );

      await expect(
        useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
      ).rejects.toBeInstanceOf(InvalidRefreshTokenError);

      expect(issuer.sign).not.toHaveBeenCalled();
    },
  );

  it('propagates unexpected repository errors', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    const failure = new Error('connection refused');
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockRejectedValue(failure);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
    ).rejects.toBe(failure);
  });

  it('rejects when the token owner no longer exists', async () => {
    const { refreshRepo, userRepo, issuer, generator } = createMocks();
    vi.mocked(generator.hash).mockReturnValue('stored-hash');
    vi.mocked(refreshRepo.findByTokenHash).mockResolvedValue(
      createStoredToken(),
    );
    vi.mocked(userRepo.findById).mockResolvedValue(null);
    const useCase = new RefreshTokenUseCase(
      refreshRepo,
      userRepo,
      issuer,
      generator,
      SEVEN_DAYS_MS,
    );

    await expect(
      useCase.execute({ companyId: COMPANY_ID, refreshToken: 'old' }),
    ).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });
});
