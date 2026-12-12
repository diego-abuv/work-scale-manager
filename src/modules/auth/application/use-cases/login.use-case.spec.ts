import { describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../../domain/errors/auth.errors.js';
import {
  DUMMY_PASSWORD_HASH,
  type IPasswordHasher,
} from '../../domain/password-hasher.port.js';
import type { IRefreshTokenGenerator } from '../../domain/refresh-token-generator.port.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import type { ITokenIssuer } from '../../domain/token-issuer.port.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import {
  Company,
  CompanyStatus,
} from '../../../companies/domain/company.entity.js';
import type { ICompanyRepository } from '../../../companies/domain/company.repository.port.js';
import { LoginUseCase } from './login.use-case.js';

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

function createMocks() {
  const repo: IUserRepository = {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findAll: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    create: vi.fn(),
  };
  const hasher: IPasswordHasher = { hash: vi.fn(), compare: vi.fn() };
  const issuer: ITokenIssuer = { sign: vi.fn() };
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
  const companyRepo: ICompanyRepository = {
    create: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn().mockResolvedValue(
      Company.reconstitute({
        id: COMPANY_ID,
        name: 'Acme',
        slug: 'acme',
        status: CompanyStatus.ACTIVE,
        provisionedAt: new Date(),
        provisioningError: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ),
    findBySlug: vi.fn(),
    update: vi.fn(),
    updateProvisioningState: vi.fn(),
    delete: vi.fn(),
  };
  return { repo, hasher, issuer, refreshRepo, generator, companyRepo };
}

function createUseCase(mocks: ReturnType<typeof createMocks>): LoginUseCase {
  return new LoginUseCase(
    mocks.repo,
    mocks.hasher,
    mocks.issuer,
    mocks.refreshRepo,
    mocks.generator,
    SEVEN_DAYS_MS,
    mocks.companyRepo,
  );
}

describe('LoginUseCase', () => {
  it('returns a token and a refresh token for valid credentials', async () => {
    const mocks = createMocks();
    const user = createUser();
    vi.mocked(mocks.repo.findByEmail).mockResolvedValue(user);
    vi.mocked(mocks.hasher.compare).mockResolvedValue(true);
    vi.mocked(mocks.issuer.sign).mockResolvedValue('token');
    vi.mocked(mocks.generator.generate).mockReturnValue({
      token: 'refresh-token',
      tokenHash: 'refresh-hash',
    });
    vi.mocked(mocks.refreshRepo.create).mockImplementation((token) =>
      Promise.resolve(token),
    );
    const useCase = createUseCase(mocks);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      email: '  Ana@ACME.com  ',
      password: 'Secret123!',
    });

    expect(result).toEqual({
      accessToken: 'token',
      refreshToken: 'refresh-token',
    });
    expect(mocks.repo.findByEmail).toHaveBeenCalledWith('ana@acme.com');
    expect(mocks.hasher.compare).toHaveBeenCalledWith('Secret123!', 'hash');
    expect(mocks.issuer.sign).toHaveBeenCalledWith({
      userId: USER_ID,
      companyId: COMPANY_ID,
      email: 'ana@acme.com',
      role: 'HR',
    });
    expect(mocks.refreshRepo.create).toHaveBeenCalledTimes(1);
    const created = vi.mocked(mocks.refreshRepo.create).mock.calls[0]?.[0];
    expect(created?.tokenHash).toBe('refresh-hash');
    expect(created?.userId).toBe(USER_ID);
    expect(created?.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects an unknown email without revealing it', async () => {
    const mocks = createMocks();
    vi.mocked(mocks.repo.findByEmail).mockResolvedValue(null);
    vi.mocked(mocks.hasher.compare).mockResolvedValue(false);
    const useCase = createUseCase(mocks);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'nobody@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(mocks.hasher.compare).toHaveBeenCalledWith(
      'Secret123!',
      DUMMY_PASSWORD_HASH,
    );
    expect(mocks.issuer.sign).not.toHaveBeenCalled();
    expect(mocks.refreshRepo.create).not.toHaveBeenCalled();
  });

  it('rejects a wrong password with the same error', async () => {
    const mocks = createMocks();
    vi.mocked(mocks.repo.findByEmail).mockResolvedValue(createUser());
    vi.mocked(mocks.hasher.compare).mockResolvedValue(false);
    const useCase = createUseCase(mocks);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(mocks.issuer.sign).not.toHaveBeenCalled();
    expect(mocks.refreshRepo.create).not.toHaveBeenCalled();
  });

  it.each(['P2021', 'P2022'])(
    'rejects with the generic error when the tenant schema is outdated (%s)',
    async (code) => {
      const mocks = createMocks();
      vi.mocked(mocks.repo.findByEmail).mockRejectedValue({ code });
      const useCase = createUseCase(mocks);

      await expect(
        useCase.execute({
          companyId: COMPANY_ID,
          email: 'ana@acme.com',
          password: 'Secret123!',
        }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);

      expect(mocks.issuer.sign).not.toHaveBeenCalled();
    },
  );

  it('propagates unexpected repository errors', async () => {
    const mocks = createMocks();
    const failure = new Error('connection refused');
    vi.mocked(mocks.repo.findByEmail).mockRejectedValue(failure);
    const useCase = createUseCase(mocks);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toBe(failure);
  });

  it('rejects an invalid company id before touching the repository', async () => {
    const mocks = createMocks();
    const useCase = createUseCase(mocks);

    await expect(
      useCase.execute({
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toThrow();

    expect(mocks.repo.findByEmail).not.toHaveBeenCalled();
  });

  it('rejects login for a missing company with the generic error', async () => {
    const mocks = createMocks();
    vi.mocked(mocks.companyRepo.findById).mockResolvedValue(null);
    vi.mocked(mocks.hasher.compare).mockResolvedValue(false);
    const useCase = createUseCase(mocks);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(mocks.repo.findByEmail).not.toHaveBeenCalled();
    expect(mocks.hasher.compare).toHaveBeenCalledWith(
      'Secret123!',
      DUMMY_PASSWORD_HASH,
    );
  });

  it.each([CompanyStatus.PENDING, CompanyStatus.FAILED])(
    'rejects login for a %s company with the generic error',
    async (status) => {
      const mocks = createMocks();
      vi.mocked(mocks.companyRepo.findById).mockResolvedValue(
        Company.reconstitute({
          id: COMPANY_ID,
          name: 'Acme',
          slug: 'acme',
          status,
          provisionedAt: null,
          provisioningError: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );
      vi.mocked(mocks.hasher.compare).mockResolvedValue(false);
      const useCase = createUseCase(mocks);

      await expect(
        useCase.execute({
          companyId: COMPANY_ID,
          email: 'ana@acme.com',
          password: 'Secret123!',
        }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);

      expect(mocks.repo.findByEmail).not.toHaveBeenCalled();
    },
  );
});
