import { describe, expect, it } from 'vitest';
import {
  RefreshTokenInvalidExpiresAtError,
  RefreshTokenInvalidTokenHashError,
  RefreshTokenInvalidUserIdError,
} from './errors/auth.errors.js';
import { RefreshToken } from './refresh-token.entity.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date();
const FUTURE = new Date(NOW.getTime() + 7 * DAY_MS);
const PAST = new Date(NOW.getTime() - 7 * DAY_MS);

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

    expect(token.isExpired(NOW)).toBe(false);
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
    const revokedAt = new Date(NOW.getTime() + DAY_MS);

    token.revoke(revokedAt);

    expect(token.isRevoked()).toBe(true);
    expect(token.revokedAt).toEqual(revokedAt);

    token.revoke(new Date(NOW.getTime() + 2 * DAY_MS));
    expect(token.revokedAt).toEqual(revokedAt);
  });
});
