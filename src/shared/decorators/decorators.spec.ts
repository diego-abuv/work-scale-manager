import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentTenant, resolveTenantId } from './current-tenant.decorator.js';
import {
  CurrentUser,
  resolveAuthenticatedUser,
} from './current-user.decorator.js';
import { ROLES_KEY, Roles } from './roles.decorator.js';
import { TenantContext } from '../tenant/tenant.context.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

const USER: AuthenticatedUser = {
  userId: 'd03843c5-1913-429f-9c46-574ecf64737f',
  companyId: COMPANY_ID,
  email: 'ana@acme.com',
  role: 'ADMIN',
  employeeId: null,
};

describe('shared decorators', () => {
  it('resolves the tenant from the authenticated user', () => {
    expect(resolveTenantId({ user: USER })).toBe(COMPANY_ID);
  });

  it('falls back to TenantContext when the request has no user', () => {
    const resolved = TenantContext.run({ companyId: COMPANY_ID }, () =>
      resolveTenantId({}),
    );

    expect(resolved).toBe(COMPANY_ID);
  });

  it('returns undefined without user and without tenant context', () => {
    expect(resolveTenantId({})).toBeUndefined();
    expect(resolveTenantId(null)).toBeUndefined();
  });

  it('resolves the authenticated user from the request', () => {
    expect(resolveAuthenticatedUser({ user: USER })).toEqual(USER);
    expect(resolveAuthenticatedUser({})).toBeUndefined();
    expect(resolveAuthenticatedUser({ user: { userId: 42 } })).toBeUndefined();
  });

  it('stores roles metadata on the handler', () => {
    class TestController {
      @Roles('ADMIN', 'HR')
      handler() {
        return 'ok';
      }
    }

    const reflector = new Reflector();
    const roles = reflector.get<string[]>(
      ROLES_KEY,
      TestController.prototype.handler,
    );

    expect(roles).toEqual(['ADMIN', 'HR']);
    expect(new TestController().handler()).toBe('ok');
  });

  it('exposes the param decorators', () => {
    expect(typeof CurrentTenant).toBe('function');
    expect(typeof CurrentUser).toBe('function');
  });
});
