import { describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import type { ITokenIssuer } from '../../domain/token-issuer.port.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { LoginUseCase } from './login.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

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
    create: vi.fn(),
  };
  const hasher: IPasswordHasher = { hash: vi.fn(), compare: vi.fn() };
  const issuer: ITokenIssuer = { sign: vi.fn() };
  return { repo, hasher, issuer };
}

describe('LoginUseCase', () => {
  it('returns a token for valid credentials', async () => {
    const { repo, hasher, issuer } = createMocks();
    const user = createUser();
    vi.mocked(repo.findByEmail).mockResolvedValue(user);
    vi.mocked(hasher.compare).mockResolvedValue(true);
    vi.mocked(issuer.sign).mockResolvedValue('token');
    const useCase = new LoginUseCase(repo, hasher, issuer);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      email: '  Ana@ACME.com  ',
      password: 'secret123',
    });

    expect(result).toEqual({
      accessToken: 'token',
      user: {
        id: USER_ID,
        email: 'ana@acme.com',
        role: 'HR',
        companyId: COMPANY_ID,
      },
    });
    expect(repo.findByEmail).toHaveBeenCalledWith('ana@acme.com');
    expect(hasher.compare).toHaveBeenCalledWith('secret123', 'hash');
    expect(issuer.sign).toHaveBeenCalledWith({
      userId: USER_ID,
      companyId: COMPANY_ID,
      email: 'ana@acme.com',
      role: 'HR',
    });
  });

  it('rejects an unknown email without revealing it', async () => {
    const { repo, hasher, issuer } = createMocks();
    vi.mocked(repo.findByEmail).mockResolvedValue(null);
    const useCase = new LoginUseCase(repo, hasher, issuer);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'nobody@acme.com',
        password: 'secret123',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(hasher.compare).not.toHaveBeenCalled();
    expect(issuer.sign).not.toHaveBeenCalled();
  });

  it('rejects a wrong password with the same error', async () => {
    const { repo, hasher, issuer } = createMocks();
    vi.mocked(repo.findByEmail).mockResolvedValue(createUser());
    vi.mocked(hasher.compare).mockResolvedValue(false);
    const useCase = new LoginUseCase(repo, hasher, issuer);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(issuer.sign).not.toHaveBeenCalled();
  });

  it('rejects an invalid company id before touching the repository', async () => {
    const { repo, hasher, issuer } = createMocks();
    const useCase = new LoginUseCase(repo, hasher, issuer);

    await expect(
      useCase.execute({
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        password: 'secret123',
      }),
    ).rejects.toThrow();

    expect(repo.findByEmail).not.toHaveBeenCalled();
  });
});
