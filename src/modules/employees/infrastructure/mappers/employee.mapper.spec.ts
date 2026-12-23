import { describe, expect, it } from 'vitest';
import { Employee } from '../../domain/employee.entity.js';
import { toDomain, toPersistence } from './employee.mapper.js';
describe('employee mapper', () => {
  it('maps', () => {
    const e = Employee.create({
      id: '1',
      name: 'Ana',
      email: 'ana@acme.com',
      document: '52998224725',
      hireDate: new Date(),
      departmentId: 'd1',
    });
    expect(toPersistence(e).document).toBe('52998224725');
    expect(
      toDomain({
        ...toPersistence(e),
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      }).name,
    ).toBe('Ana');
  });
});
