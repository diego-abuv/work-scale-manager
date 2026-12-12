import { describe, expect, it } from 'vitest';
import type { RefreshToken as PrismaRefreshToken } from '../../../../generated/prisma-tenant/index.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import { toDomain, toPersistence } from './refresh-token.mapper.js';

function createRecord(): PrismaRefreshToken {
  return {
    id: 'd03843c5-1913-429f-9c46-574ecf64737f',
    tokenHash: 'a'.repeat(64),
    userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
    expiresAt: new Date('2026-12-16T19:00:00.000Z'),
    revokedAt: null,
    createdAt: new Date('2026-12-09T19:00:00.000Z'),
    updatedAt: new Date('2026-12-09T19:00:00.000Z'),
  };
}

describe('refresh token mapper', () => {
  it('converts a tenant record to a domain refresh token', () => {
    const token = toDomain(createRecord());

    expect(token).toBeInstanceOf(RefreshToken);
    expect(token.userId).toBe('e03843c5-1913-429f-9c46-574ecf64737f');
    expect(token.isRevoked()).toBe(false);
  });

  it('converts a domain refresh token to persistence data', () => {
    const token = toDomain(createRecord());
    token.revoke(new Date('2026-12-10T10:00:00.000Z'));

    expect(toPersistence(token)).toEqual({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
      tokenHash: 'a'.repeat(64),
      expiresAt: new Date('2026-12-16T19:00:00.000Z'),
      revokedAt: new Date('2026-12-10T10:00:00.000Z'),
    });
  });
});
