import { describe, expect, it } from 'vitest';
import type { AuthenticatedUser } from '../../../../shared/auth/authenticated-user.js';
import { User } from '../../domain/user.entity.js';
import {
  toAuthMeResponse,
  toLoginResponse,
  toUserResponse,
} from './auth-response.mapper.js';

describe('auth response mapper', () => {
  it('maps a domain user to the user response', () => {
    const user = User.reconstitute({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
      employeeId: null,
      createdAt: new Date('2026-01-01T10:00:00.000Z'),
      updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    });

    const response = toUserResponse(user);

    expect(response).toEqual({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      role: 'HR',
      employeeId: null,
      createdAt: new Date('2026-01-01T10:00:00.000Z'),
      updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    });
  });

  it('maps a login result to the login response', () => {
    const response = toLoginResponse(
      {
        accessToken: 'token',
        refreshToken: 'refresh-token',
        user: {
          id: 'd03843c5-1913-429f-9c46-574ecf64737f',
          email: 'ana@acme.com',
          role: 'HR',
          companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
        },
      },
      '1h',
      '7d',
    );

    expect(response).toEqual({
      accessToken: 'token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: '1h',
      refreshExpiresIn: '7d',
      user: {
        id: 'd03843c5-1913-429f-9c46-574ecf64737f',
        email: 'ana@acme.com',
        role: 'HR',
        companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
      },
    });
  });

  it('maps the authenticated user to the me response', () => {
    const user: AuthenticatedUser = {
      userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
      companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      role: 'ADMIN',
    };

    expect(toAuthMeResponse(user)).toEqual({
      userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
      companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      role: 'ADMIN',
    });
  });
});
