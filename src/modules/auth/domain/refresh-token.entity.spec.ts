import { describe, expect, it } from 'vitest';
import {
  RefreshTokenInvalidExpiresAtError,
  RefreshTokenInvalidTokenHashError,
  RefreshTokenInvalidUserIdError,
} from './errors/auth.errors.js';
import { RefreshToken } from './refresh-token.entity.js';

const NOW = new Date('2026-12-09T19:00:00.000Z');
const FUTURE = new Date('2026-12-16T19:00:00.000Z');
const PAST = new Date('2026-12-02T19:00:00.000Z');

function createToken(
  overrides: Partial<{
    expiresAt: Date;
    revokedAt: Date | null;
  }> = {},
): RefreshToken {
  return RefreshToken.reconstitute({
    id: 'd03843c5-1913-429f-9c46-574ecf64737f',
    userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
    tokenHash: 'a'.repeat(64),
    expiresAt: overrides.expiresAt ?? FUTURE,
    revokedAt: overrides.revokedAt ?? null,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

describe('RefreshToken', () => {
  it('creates a valid token', () => {
    const token = RefreshToken.create({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
      tokenHash: 'a'.repeat(64),
      expiresAt: FUTURE,
    });

    expect(token.isExpired(new Date('2026-12-09T19:00:00.000Z'))).toBe(false);
    expect(token.isRevoked()).toBe(false);
    expect(token.revokedAt).toBeNull();
  });

  it('rejects an empty token hash', () => {
    expect(() =>
      RefreshToken.create({
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
        tokenHash: '  ',
        expiresAt: FUTURE,
      }),
    ).toThrow(RefreshTokenInvalidTokenHashError);
  });

  it('rejects an empty user id', () => {
    expect(() =>
      RefreshToken.create({
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        userId: '',
        tokenHash: 'a'.repeat(64),
        expiresAt: FUTURE,
      }),
    ).toThrow(RefreshTokenInvalidUserIdError);
  });

  it('rejects an expiration in the past on create', () => {
    expect(() =>
      RefreshToken.create({
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        userId: 'e03843c5-1913-429f-9c46-574ecf64737f',
        tokenHash: 'a'.repeat(64),
        expiresAt: PAST,
      }),
    ).toThrow(RefreshTokenInvalidExpiresAtError);
  });

  it('reports an expired token', () => {
    const token = createToken({ expiresAt: PAST });

    expect(token.isExpired(NOW)).toBe(true);
  });

  it('revokes a token once', () => {
    const token = createToken();
    const revokedAt = new Date('2026-12-10T10:00:00.000Z');

    token.revoke(revokedAt);

    expect(token.isRevoked()).toBe(true);
    expect(token.revokedAt).toEqual(revokedAt);

    token.revoke(new Date('2026-12-11T10:00:00.000Z'));
    expect(token.revokedAt).toEqual(revokedAt);
  });
});
