import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import { Department } from '../../domain/department.entity.js';
import { DepartmentNameTakenError } from '../../domain/errors/department.errors.js';
import {
  PrismaDepartmentRepository,
  translateDepartmentPrismaError,
} from './prisma-department.repository.js';
describe('PrismaDepartmentRepository', () => {
  it('translates unique violation', () => {
    const e = new Prisma.PrismaClientKnownRequestError('x', {
      code: 'P2002',
      clientVersion: '7',
    });
    expect(() => translateDepartmentPrismaError(e)).toThrow(
      DepartmentNameTakenError,
    );
  });
  it('creates through tenant client', async () => {
    const d = Department.create({
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Production',
    });
    const client = {
      department: {
        create: vi.fn(() =>
          Promise.resolve({
            id: d.id,
            name: d.name,
            isActive: true,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
          }),
        ),
      },
    };
    const repo = new PrismaDepartmentRepository({ client } as never);
    expect((await repo.create(d)).name).toBe('Production');
  });
});
describe('PrismaDepartmentRepository queries', () => {
  it('finds, lists and updates through tenant client', async () => {
    const d = Department.create({
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Production',
    });
    const record = {
      id: d.id,
      name: d.name,
      isActive: true,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    };
    const client = {
      department: {
        update: vi.fn(() => Promise.resolve(record)),
        findUnique: vi.fn(() => Promise.resolve(record)),
        findFirst: vi.fn(() => Promise.resolve(null)),
        findMany: vi.fn(() => Promise.resolve([record])),
        count: vi.fn(() => Promise.resolve(1)),
      },
    };
    const repo = new PrismaDepartmentRepository({ client } as never);
    expect((await repo.update(d)).name).toBe('Production');
    expect((await repo.findById(d.id))?.name).toBe('Production');
    expect(await repo.findByName('Missing')).toBeNull();
    const listed = await repo.list({
      page: 1,
      limit: 10,
      search: 'prod',
      isActive: true,
    });
    expect(listed.total).toBe(1);
    expect(listed.items[0]?.name).toBe('Production');
  });
  it('translates not found and rethrows unknown', () => {
    const e = new Prisma.PrismaClientKnownRequestError('x', {
      code: 'P2025',
      clientVersion: '7',
    });
    expect(() => translateDepartmentPrismaError(e)).toThrow('not found');
    expect(() => translateDepartmentPrismaError(new Error('boom'))).toThrow(
      'boom',
    );
  });
});
