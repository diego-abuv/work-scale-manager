import { describe, expect, it } from 'vitest';
import type { User as PrismaUser } from '../../../../generated/prisma-tenant/index.js';
import { User } from '../../domain/user.entity.js';
import { toDomain, toPersistence } from './user.mapper.js';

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

describe('user mapper', () => {
  it('converts a tenant record to a domain user', () => {
    const user = toDomain(createRecord());

    expect(user).toBeInstanceOf(User);
    expect(user.email).toBe('ana@acme.com');
    expect(user.role).toBe('HR');
    expect(user.createdAt).toEqual(new Date('2026-01-01T10:00:00.000Z'));
  });

  it('converts a domain user to persistence data', () => {
    const user = toDomain(createRecord());

    expect(toPersistence(user)).toEqual({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
      employeeId: null,
      isActive: true,
    });
  });
});
