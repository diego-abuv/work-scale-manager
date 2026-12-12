import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { JwtStrategy } from './jwt.strategy.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

function createStrategy(): JwtStrategy {
  const config = {
    get: () => 'test-jwt-secret-that-is-long-enough',
    getOrThrow: () => 'test-jwt-secret-that-is-long-enough',
  } as unknown as ConfigService;
  return new JwtStrategy(config);
}

describe('JwtStrategy', () => {
  it('maps a valid payload to the authenticated user', () => {
    const strategy = createStrategy();

    expect(
      strategy.validate({
        sub: 'd03843c5-1913-429f-9c46-574ecf64737f',
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        role: 'HR',
      }),
    ).toEqual({
      userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
      companyId: COMPANY_ID,
      email: 'ana@acme.com',
      role: 'HR',
    });
  });

  it('rejects a payload with an invalid role', () => {
    const strategy = createStrategy();

    expect(() =>
      strategy.validate({
        sub: 'd03843c5-1913-429f-9c46-574ecf64737f',
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        role: 'SUPERADMIN',
      }),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a payload with an invalid subject', () => {
    const strategy = createStrategy();

    expect(() =>
      strategy.validate({
        sub: 'not-a-uuid',
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        role: 'HR',
      }),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a payload with an invalid company id', () => {
    const strategy = createStrategy();

    expect(() =>
      strategy.validate({
        sub: 'd03843c5-1913-429f-9c46-574ecf64737f',
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        role: 'HR',
      }),
    ).toThrow();
  });

  it('rejects a payload missing the subject', () => {
    const strategy = createStrategy();

    expect(() =>
      strategy.validate({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        role: 'HR',
      }),
    ).toThrow(UnauthorizedException);
  });
});
