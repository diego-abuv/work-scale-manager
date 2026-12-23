import { describe, expect, it } from 'vitest';
import { Employee } from './employee.entity.js';
import { EmployeeInvalidError } from './errors/employee.errors.js';
const base = {
  id: '1',
  name: ' Ana Silva ',
  email: 'ANA@ACME.COM',
  document: '529.982.247-25',
  hireDate: new Date('2026-01-10'),
  departmentId: 'd1',
};
describe('Employee', () => {
  it('normalizes and toggles active', () => {
    const e = Employee.create(base);
    expect(e.name).toBe('Ana Silva');
    expect(e.email).toBe('ana@acme.com');
    expect(e.document).toBe('52998224725');
    e.deactivate(new Date('2026-06-01'));
    expect(e.isActive).toBe(false);
    expect(e.terminationDate?.toISOString()).toContain('2026-06-01');
    e.reactivate();
    expect(e.isActive).toBe(true);
    expect(e.terminationDate).toBeNull();
  });
  it('rejects invalid cpf and email', () => {
    expect(() => Employee.create({ ...base, document: '123' })).toThrow(
      EmployeeInvalidError,
    );
    expect(() => Employee.create({ ...base, email: 'x' })).toThrow(
      EmployeeInvalidError,
    );
  });
});
