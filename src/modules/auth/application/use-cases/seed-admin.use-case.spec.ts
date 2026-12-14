import { describe, expect, it, vi } from 'vitest';
import { UserEmailTakenError } from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { CreateUserUseCase } from './create-user.use-case.js';
import { SeedAdminUseCase } from './seed-admin.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

function createUser(): User {
  return User.reconstitute({
    id: 'd03843c5-1913-429f-9c46-574ecf64737f',
    email: 'admin@acme.com',
    passwordHash: 'hash',
    role: 'ADMIN',
    employeeId: null,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  });
}

function createMocks() {
  const createUserUseCase = {
    execute: vi.fn(),
  } as unknown as CreateUserUseCase;
  const repo: IUserRepository = {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findAll: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    create: vi.fn(),
  };
  return { createUserUseCase, repo };
}

describe('SeedAdminUseCase', () => {
  it('creates the first admin when the email does not exist', async () => {
    const { createUserUseCase, repo } = createMocks();
    vi.mocked(createUserUseCase.execute).mockResolvedValue(createUser());
    const useCase = new SeedAdminUseCase(createUserUseCase, repo);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      email: 'admin@acme.com',
      password: 'Secret123!',
    });

    expect(result.created).toBe(true);
    expect(result.user.role).toBe('ADMIN');
    expect(createUserUseCase.execute).toHaveBeenCalledWith({
      companyId: COMPANY_ID,
      email: 'admin@acme.com',
      password: 'Secret123!',
      role: 'ADMIN',
    });
    expect(repo.findByEmail).not.toHaveBeenCalled();
  });

  it('is idempotent: returns the existing admin without creating a duplicate', async () => {
    const { createUserUseCase, repo } = createMocks();
    vi.mocked(createUserUseCase.execute).mockRejectedValue(
      new UserEmailTakenError(),
    );
    vi.mocked(repo.findByEmail).mockResolvedValue(createUser());
    const useCase = new SeedAdminUseCase(createUserUseCase, repo);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      email: '  ADMIN@acme.com  ',
      password: 'Secret123!',
    });

    expect(result.created).toBe(false);
    expect(result.user.email).toBe('admin@acme.com');
    expect(repo.findByEmail).toHaveBeenCalledWith('admin@acme.com');
  });

  it('propagates errors other than a taken email', async () => {
    const { createUserUseCase, repo } = createMocks();
    const failure = new Error('database down');
    vi.mocked(createUserUseCase.execute).mockRejectedValue(failure);
    const useCase = new SeedAdminUseCase(createUserUseCase, repo);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'admin@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toThrow('database down');
  });

  it('explains when the company does not exist or the tenant is not provisioned', async () => {
    const { createUserUseCase, repo } = createMocks();
    const failure = Object.assign(new Error('table does not exist'), {
      code: 'P2021',
    });
    vi.mocked(createUserUseCase.execute).mockRejectedValue(failure);
    const useCase = new SeedAdminUseCase(createUserUseCase, repo);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        email: 'admin@acme.com',
        password: 'Secret123!',
      }),
    ).rejects.toThrow(
      'Empresa não encontrada ou tenant não provisionado — crie a empresa primeiro',
    );
  });
});
