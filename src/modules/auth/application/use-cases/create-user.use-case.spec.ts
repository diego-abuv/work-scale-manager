import { describe, expect, it, vi } from 'vitest';
import {
  UserEmailTakenError,
  UserInvalidPasswordError,
} from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { CreateUserUseCase } from './create-user.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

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
  return { repo, hasher };
}

describe('CreateUserUseCase', () => {
  it('hashes the password and creates a normalized user', async () => {
    const { repo, hasher } = createMocks();
    vi.mocked(repo.findByEmail).mockResolvedValue(null);
    vi.mocked(hasher.hash).mockResolvedValue('hashed');
    vi.mocked(repo.create).mockImplementation((user) => Promise.resolve(user));
    const useCase = new CreateUserUseCase(repo, hasher);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      email: '  Ana@ACME.com  ',
      password: 'Secret123!',
      role: 'ADMIN',
      employeeId: null,
    });

    expect(result).toBeInstanceOf(User);
    expect(result.email).toBe('ana@acme.com');
    expect(result.role).toBe('ADMIN');
    expect(result.passwordHash).toBe('hashed');
    expect(hasher.hash).toHaveBeenCalledWith('Secret123!');
    expect(repo.findByEmail).toHaveBeenCalledWith('ana@acme.com');
  });

  it('rejects a duplicated email in the tenant', async () => {
    const { repo, hasher } = createMocks();
    const existing = User.reconstitute({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
      employeeId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(repo.findByEmail).mockResolvedValue(existing);
    const useCase = new CreateUserUseCase(repo, hasher);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'Secret123!',
        role: 'HR',
        employeeId: null,
      }),
    ).rejects.toBeInstanceOf(UserEmailTakenError);

    expect(hasher.hash).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('rejects a short password before hashing', async () => {
    const { repo, hasher } = createMocks();
    const useCase = new CreateUserUseCase(repo, hasher);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'short',
        role: 'HR',
        employeeId: null,
      }),
    ).rejects.toBeInstanceOf(UserInvalidPasswordError);

    expect(repo.findByEmail).not.toHaveBeenCalled();
  });

  it('rejects an invalid company id', async () => {
    const { repo, hasher } = createMocks();
    const useCase = new CreateUserUseCase(repo, hasher);

    await expect(
      useCase.execute({
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        password: 'Secret123!',
        role: 'HR',
        employeeId: null,
      }),
    ).rejects.toThrow();

    expect(repo.findByEmail).not.toHaveBeenCalled();
  });
});
