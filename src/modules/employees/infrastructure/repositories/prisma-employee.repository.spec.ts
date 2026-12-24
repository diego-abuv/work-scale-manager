import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import { Employee } from '../../domain/employee.entity.js';
import {
  EmployeeDepartmentNotFoundError,
  EmployeeDocumentTakenError,
  EmployeeEmailTakenError,
  EmployeeNotFoundError,
} from '../../domain/errors/employee.errors.js';
import {
  PrismaEmployeeDepartmentLookup,
  PrismaEmployeeRepository,
  translateEmployeePrismaError,
} from './prisma-employee.repository.js';

function makeEmployee() {
  return Employee.create({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Ana',
    email: 'ana@acme.com',
    document: '52998224725',
    hireDate: new Date('2026-01-10'),
    departmentId: '00000000-0000-4000-8000-000000000002',
  });
}
function record(e: Employee) {
  return {
    id: e.id,
    name: e.name,
    email: e.email,
    document: e.document,
    hireDate: e.hireDate,
    departmentId: e.departmentId,
    isActive: true,
    terminationDate: null,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}
describe('PrismaEmployeeRepository', () => {
  it('creates, updates, finds and lists', async () => {
    const e = makeEmployee();
    const r = record(e);
    const client = {
      employee: {
        create: vi.fn(() => Promise.resolve(r)),
        update: vi.fn(() => Promise.resolve(r)),
        findUnique: vi.fn(() => Promise.resolve(r)),
        findMany: vi.fn(() => Promise.resolve([r])),
        count: vi.fn(() => Promise.resolve(1)),
      },
      department: {
        findUnique: vi.fn(() =>
          Promise.resolve({ id: e.departmentId, isActive: true }),
        ),
      },
    };
    const repo = new PrismaEmployeeRepository({ client } as never);
    expect((await repo.create(e)).name).toBe('Ana');
    expect((await repo.update(e)).name).toBe('Ana');
    expect((await repo.findById(e.id))?.name).toBe('Ana');
    expect((await repo.findByEmail(e.email))?.name).toBe('Ana');
    expect((await repo.findByDocument(e.document))?.name).toBe('Ana');
    const listed = await repo.list({
      page: 1,
      limit: 10,
      search: 'ana',
      departmentId: e.departmentId,
      isActive: true,
    });
    expect(listed.total).toBe(1);
    const lookup = new PrismaEmployeeDepartmentLookup({ client } as never);
    expect(await lookup.findById(e.departmentId)).toMatchObject({
      isActive: true,
    });
  });
  it('translates prisma errors', () => {
    const mk = (code: string, meta?: Record<string, unknown>) =>
      new Prisma.PrismaClientKnownRequestError('x', {
        code,
        clientVersion: '7',
        meta,
      });
    expect(() =>
      translateEmployeePrismaError(mk('P2002', { target: ['document'] })),
    ).toThrow(EmployeeDocumentTakenError);
    expect(() =>
      translateEmployeePrismaError(mk('P2002', { target: ['email'] })),
    ).toThrow(EmployeeEmailTakenError);
    expect(() => translateEmployeePrismaError(mk('P2003'))).toThrow(
      EmployeeDepartmentNotFoundError,
    );
    expect(() => translateEmployeePrismaError(mk('P2025'))).toThrow(
      EmployeeNotFoundError,
    );
    expect(() => translateEmployeePrismaError(new Error('boom'))).toThrow(
      'boom',
    );
  });
});
