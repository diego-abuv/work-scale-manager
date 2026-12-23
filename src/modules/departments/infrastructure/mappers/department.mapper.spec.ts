import { describe, expect, it } from 'vitest';
import { Department } from '../../domain/department.entity.js';
import { toDomain, toPersistence } from './department.mapper.js';
describe('department mapper', () => {
  it('maps both ways', () => {
    const d = Department.create({ id: '1', name: 'Production' });
    expect(toPersistence(d)).toMatchObject({
      id: '1',
      name: 'Production',
      isActive: true,
    });
    expect(
      toDomain({
        id: '1',
        name: 'Production',
        isActive: false,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      }).isActive,
    ).toBe(false);
  });
});
