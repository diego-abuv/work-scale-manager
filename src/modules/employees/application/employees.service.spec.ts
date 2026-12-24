import { describe, expect, it } from 'vitest';
import { Employee } from '../domain/employee.entity.js';
import {
  EmployeeDepartmentInactiveError,
  EmployeeDocumentTakenError,
  EmployeeNotFoundError,
} from '../domain/errors/employee.errors.js';
import type {
  IEmployeeDepartmentLookup,
  IEmployeeRepository,
} from '../domain/employee.repository.port.js';
import { EmployeesService } from './employees.service.js';
function setup(active = true) {
  const items = new Map<string, Employee>();
  const repo: IEmployeeRepository = {
    create: (e) => {
      items.set(e.id, e);
      return Promise.resolve(e);
    },
    update: (e) => {
      items.set(e.id, e);
      return Promise.resolve(e);
    },
    findById: (id) => Promise.resolve(items.get(id) ?? null),
    findByEmail: (em) =>
      Promise.resolve([...items.values()].find((e) => e.email === em) ?? null),
    findByDocument: (d) =>
      Promise.resolve(
        [...items.values()].find((e) => e.document === d) ?? null,
      ),
    list: () =>
      Promise.resolve({ items: [...items.values()], total: items.size }),
  };
  const lookup: IEmployeeDepartmentLookup = {
    findById: (id) =>
      Promise.resolve(id === 'd1' ? { id, isActive: active } : null),
  };
  return new EmployeesService(repo, lookup);
}
const cmd = {
  name: 'Ana',
  email: 'ana@acme.com',
  document: '529.982.247-25',
  hireDate: new Date('2026-01-10'),
  departmentId: 'd1',
};
describe('EmployeesService', () => {
  it('creates, lists, gets me, deactivates', async () => {
    const s = setup();
    const e = await s.create(cmd);
    expect(e.document).toBe('52998224725');
    expect((await s.list({})).total).toBe(1);
    expect((await s.getMe(e.id)).id).toBe(e.id);
    expect((await s.deactivate(e.id)).isActive).toBe(false);
    expect((await s.reactivate(e.id)).isActive).toBe(true);
  });
  it('rejects duplicate document, inactive department and unlinked me', async () => {
    const s = setup();
    await s.create(cmd);
    await expect(s.create({ ...cmd, email: 'b@acme.com' })).rejects.toThrow(
      EmployeeDocumentTakenError,
    );
    await expect(setup(false).create(cmd)).rejects.toThrow(
      EmployeeDepartmentInactiveError,
    );
    await expect(s.getMe(null)).rejects.toThrow(EmployeeNotFoundError);
  });
});
