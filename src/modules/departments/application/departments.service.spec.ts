import { describe, expect, it } from 'vitest';
import { Department } from '../domain/department.entity.js';
import {
  DepartmentNameTakenError,
  DepartmentNotFoundError,
} from '../domain/errors/department.errors.js';
import type { IDepartmentRepository } from '../domain/department.repository.port.js';
import { DepartmentsService } from './departments.service.js';
function fakeRepo(): IDepartmentRepository {
  const items = new Map<string, Department>();
  return {
    create: (d) => {
      items.set(d.id, d);
      return Promise.resolve(d);
    },
    update: (d) => {
      items.set(d.id, d);
      return Promise.resolve(d);
    },
    findById: (id) => Promise.resolve(items.get(id) ?? null),
    findByName: (n) =>
      Promise.resolve(
        [...items.values()].find(
          (d) => d.name.toLowerCase() === n.toLowerCase(),
        ) ?? null,
      ),
    list: () =>
      Promise.resolve({ items: [...items.values()], total: items.size }),
  };
}
describe('DepartmentsService', () => {
  it('creates, lists, updates, deactivates and reactivates', async () => {
    const s = new DepartmentsService(fakeRepo());
    const c = await s.create({ name: 'Production' });
    expect((await s.list({})).total).toBe(1);
    expect((await s.getById(c.id)).name).toBe('Production');
    expect((await s.update({ id: c.id, name: 'Quality' })).name).toBe(
      'Quality',
    );
    expect((await s.deactivate(c.id)).isActive).toBe(false);
    expect((await s.reactivate(c.id)).isActive).toBe(true);
  });
  it('rejects duplicate name and missing department', async () => {
    const s = new DepartmentsService(fakeRepo());
    await s.create({ name: 'Production' });
    await expect(s.create({ name: 'production' })).rejects.toThrow(
      DepartmentNameTakenError,
    );
    await expect(s.getById('missing')).rejects.toThrow(DepartmentNotFoundError);
  });
});
