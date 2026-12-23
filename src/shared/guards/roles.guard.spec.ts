import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

function createContext(user?: AuthenticatedUser, roles?: string[]) {
  const reflector = new Reflector();
  vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(roles);
  const context = {
    getHandler: vi.fn().mockReturnValue(() => undefined),
    getClass: vi.fn().mockReturnValue(class {}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  };
  return { guard: new RolesGuard(reflector), context };
}

const ADMIN_USER: AuthenticatedUser = {
  userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
  companyId: 'c03843c5-1913-429f-9c46-574ecf64737f',
  email: 'ana@acme.com',
  role: 'ADMIN',
  employeeId: null,
};

describe('RolesGuard', () => {
  it('allows the request when no roles are required', () => {
    const { guard, context } = createContext(undefined, undefined);

    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('allows a user whose role is required', () => {
    const { guard, context } = createContext(ADMIN_USER, ['ADMIN', 'HR']);

    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('rejects a user whose role is not required', () => {
    const { guard, context } = createContext(
      { ...ADMIN_USER, role: 'EMPLOYEE' },
      ['ADMIN'],
    );

    expect(() => guard.canActivate(context as never)).toThrow(
      ForbiddenException,
    );
  });

  it('rejects an unauthenticated request when roles are required', () => {
    const { guard, context } = createContext(undefined, ['ADMIN']);

    expect(() => guard.canActivate(context as never)).toThrow(
      UnauthorizedException,
    );
  });

  it('exposes the roles metadata key', () => {
    expect(ROLES_KEY).toBe('roles');
  });
});
