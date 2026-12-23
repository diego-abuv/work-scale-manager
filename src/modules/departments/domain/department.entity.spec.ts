import { describe, expect, it } from 'vitest';
import { Department } from './department.entity.js';
import { DepartmentInvalidNameError } from './errors/department.errors.js';
describe('Department', () => {
  it('normalizes name and toggles active', () => {
    const d = Department.create({ id: '1', name: '  Production  Line ' });
    expect(d.name).toBe('Production Line');
    expect(d.isActive).toBe(true);
    d.deactivate();
    expect(d.isActive).toBe(false);
    d.reactivate();
    expect(d.isActive).toBe(true);
    d.rename(' Quality ');
    expect(d.name).toBe('Quality');
  });
  it('rejects empty name', () => {
    expect(() => Department.create({ id: '1', name: ' ' })).toThrow(
      DepartmentInvalidNameError,
    );
  });
});
