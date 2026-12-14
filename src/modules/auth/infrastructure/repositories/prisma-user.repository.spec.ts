import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import {
  UserEmailTakenError,
  UserEmployeeNotFoundError,
} from '../../domain/errors/auth.errors.js';
import type { User as PrismaUser } from '../../../../generated/prisma-tenant/index.js';
import type { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import { User } from '../../domain/user.entity.js';
import { PrismaUserRepository } from './prisma-user.repository.js';

function createRecord(): PrismaUser {
  return {
    id: 'd03843c5-1913-429f-9c46-574ecf64737f',
    email: 'ana@acme.com',
    passwordHash: 'hash',
    role: 'HR',
    employeeId: null,
    isActive: true,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  };
}

function createRepository() {
  const userClient = {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const tenantPrisma = {
    client: { user: userClient },
  } as unknown as TenantPrismaService;
  return {
    repo: new PrismaUserRepository(tenantPrisma),
    userClient,
  };
}

function createUser(): User {
  return User.reconstitute({
    ...createRecord(),
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  });
}

describe('PrismaUserRepository', () => {
  it('finds a user by email in the tenant schema', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.findUnique).mockResolvedValue(createRecord());

    const found = await repo.findByEmail('ana@acme.com');

    expect(found).toBeInstanceOf(User);
    expect(found?.email).toBe('ana@acme.com');
    expect(userClient.findUnique).toHaveBeenCalledWith({
      where: { email: 'ana@acme.com' },
    });
  });

  it('returns null when the email is not found', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.findUnique).mockResolvedValue(null);

    await expect(repo.findByEmail('nobody@acme.com')).resolves.toBeNull();
  });

  it('finds a user by id', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.findUnique).mockResolvedValue(createRecord());

    const found = await repo.findById('d03843c5-1913-429f-9c46-574ecf64737f');

    expect(found?.id).toBe('d03843c5-1913-429f-9c46-574ecf64737f');
    expect(userClient.findUnique).toHaveBeenCalledWith({
      where: { id: 'd03843c5-1913-429f-9c46-574ecf64737f' },
    });
  });

  it('lists users ordered by createdAt desc', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.findMany).mockResolvedValue([createRecord()]);

    const result = await repo.findAll();

    expect(result).toHaveLength(1);
    expect(result[0]?.isActive).toBe(true);
    expect(userClient.findMany).toHaveBeenCalledWith({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  });

  it('creates a user in the tenant schema', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.create).mockResolvedValue(createRecord());

    const created = await repo.create(createUser());

    expect(created).toBeInstanceOf(User);
    expect(userClient.create).toHaveBeenCalledWith({
      data: {
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        email: 'ana@acme.com',
        passwordHash: 'hash',
        role: 'HR',
        employeeId: null,
        isActive: true,
      },
    });
  });

  it('maps P2002 to UserEmailTakenError on create', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('database error', {
        code: 'P2002',
        clientVersion: '7.10.1',
      }),
    );

    await expect(repo.create(createUser())).rejects.toThrow(
      UserEmailTakenError,
    );
  });

  it('maps the employeeId P2003 to UserEmployeeNotFoundError on create', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('database error', {
        code: 'P2003',
        clientVersion: '7.10.1',
        meta: { field_name: 'User_employeeId_fkey' },
      }),
    );

    await expect(repo.create(createUser())).rejects.toThrow(
      UserEmployeeNotFoundError,
    );
  });

  it.each([
    { field_name: 'User_departmentId_fkey' },
    { constraint: 'User_departmentId_fkey' },
    undefined,
  ])('propagates a P2003 from another constraint (%o)', async (meta) => {
    const { repo, userClient } = createRepository();
    const failure = new Prisma.PrismaClientKnownRequestError('database error', {
      code: 'P2003',
      clientVersion: '7.10.1',
      meta,
    });
    vi.mocked(userClient.create).mockRejectedValue(failure);

    await expect(repo.create(createUser())).rejects.toBe(failure);
  });

  it('updates a user and maps P2025 to UserNotFoundError', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.update).mockResolvedValue({
      ...createRecord(),
      isActive: false,
    });
    const user = createUser();
    user.block();

    const updated = await repo.update(user);

    expect(updated.isActive).toBe(false);
    expect(userClient.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: {
        email: 'ana@acme.com',
        passwordHash: 'hash',
        role: 'HR',
        employeeId: null,
        isActive: false,
      },
    });

    vi.mocked(userClient.update).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('database error', {
        code: 'P2025',
        clientVersion: '7.10.1',
      }),
    );
    await expect(repo.update(user)).rejects.toThrow('User not found');
  });

  it('deletes a user and maps P2025 to UserNotFoundError', async () => {
    const { repo, userClient } = createRepository();
    vi.mocked(userClient.delete).mockResolvedValue(createRecord());

    await repo.delete('d03843c5-1913-429f-9c46-574ecf64737f');

    expect(userClient.delete).toHaveBeenCalledWith({
      where: { id: 'd03843c5-1913-429f-9c46-574ecf64737f' },
    });

    vi.mocked(userClient.delete).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('database error', {
        code: 'P2025',
        clientVersion: '7.10.1',
      }),
    );
    await expect(
      repo.delete('d03843c5-1913-429f-9c46-574ecf64737f'),
    ).rejects.toThrow('User not found');
  });
});
