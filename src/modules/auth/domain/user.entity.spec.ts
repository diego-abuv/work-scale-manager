import { describe, expect, it } from 'vitest';
import { User } from './user.entity.js';
import { USER_ROLES } from '../../../shared/auth/user-role.js';

const ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const CREATED_AT = new Date('2026-01-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-01-02T10:00:00.000Z');

function validProps() {
  return {
    id: ID,
    email: 'ana@acme.com',
    passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz0123456789ABCD',
    role: 'HR' as const,
    employeeId: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
  };
}

describe('User entity', () => {
  it('creates a user with normalized email', () => {
    const user = User.create({
      id: ID,
      email: '  Ana@ACME.com  ',
      passwordHash: 'hash',
      role: 'ADMIN',
      employeeId: null,
    });

    expect(user.id).toBe(ID);
    expect(user.email).toBe('ana@acme.com');
    expect(user.role).toBe('ADMIN');
    expect(user.employeeId).toBeNull();
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it('accepts every role of the tenant', () => {
    for (const role of USER_ROLES) {
      expect(
        User.create({
          ...validProps(),
          role,
          employeeId: role === 'EMPLOYEE' ? ID : null,
        }).role,
      ).toBe(role);
    }
  });

  it('requires an employee link for EMPLOYEE users', () => {
    expect(() =>
      User.create({ ...validProps(), role: 'EMPLOYEE', employeeId: null }),
    ).toThrow(/employee/);
  });

  it('rejects an invalid email', () => {
    expect(() =>
      User.create({ ...validProps(), email: 'not-an-email' }),
    ).toThrow(/email/);
    expect(() => User.create({ ...validProps(), email: 'ana@' })).toThrow(
      /email/,
    );
  });

  it('rejects an invalid role', () => {
    expect(() =>
      User.create({
        ...validProps(),
        role: 'SUPERADMIN' as never,
      }),
    ).toThrow(/role/);
  });

  it('rejects an empty password hash', () => {
    expect(() => User.create({ ...validProps(), passwordHash: '  ' })).toThrow(
      /password/,
    );
  });

  it('reconstitutes a user from persistence', () => {
    const user = User.reconstitute(validProps());

    expect(user.email).toBe('ana@acme.com');
    expect(user.role).toBe('HR');
    expect(user.createdAt).toBe(CREATED_AT);
    expect(user.updatedAt).toBe(UPDATED_AT);
  });
});
