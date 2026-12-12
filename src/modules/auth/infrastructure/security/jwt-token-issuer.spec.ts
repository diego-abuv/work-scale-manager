import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { JwtTokenIssuer } from './jwt-token-issuer.js';

describe('JwtTokenIssuer', () => {
  it('signs a token carrying user, company and role', async () => {
    const jwtService = new JwtService({
      secret: 'test-jwt-secret-that-is-long-enough',
      signOptions: { expiresIn: '1h' },
    });
    const issuer = new JwtTokenIssuer(jwtService);

    const token = await issuer.sign({
      userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
      companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      role: 'HR',
    });

    const decoded =
      await jwtService.verifyAsync<Record<string, unknown>>(token);

    expect(decoded).toMatchObject({
      sub: 'd03843c5-1913-429f-9c46-574ecf64737f',
      companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      role: 'HR',
    });
  });
});
