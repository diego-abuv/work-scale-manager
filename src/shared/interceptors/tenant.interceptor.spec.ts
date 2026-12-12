import { UnauthorizedException } from '@nestjs/common';
import { lastValueFrom, Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { TenantContext } from '../tenant/tenant.context.js';
import { TenantInterceptor } from './tenant.interceptor.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

function createContext(user?: { companyId?: string }) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  };
}

describe('TenantInterceptor', () => {
  it('populates TenantContext with the companyId from the JWT', async () => {
    const interceptor = new TenantInterceptor();
    let captured: string | undefined;

    const handler = {
      handle: () =>
        new Observable<string>((subscriber) => {
          captured = TenantContext.store?.companyId;
          subscriber.next('ok');
          subscriber.complete();
        }),
    };

    const result = await lastValueFrom(
      interceptor.intercept(
        createContext({ companyId: COMPANY_ID }) as never,
        handler as never,
      ),
    );

    expect(result).toBe('ok');
    expect(captured).toBe(COMPANY_ID);
    expect(TenantContext.store).toBeUndefined();
  });

  it('passes the handler result through', async () => {
    const interceptor = new TenantInterceptor();
    const handler = { handle: () => of('value') };

    await expect(
      lastValueFrom(
        interceptor.intercept(
          createContext({ companyId: COMPANY_ID }) as never,
          handler as never,
        ),
      ),
    ).resolves.toBe('value');
  });

  it('rejects a request without an authenticated tenant', () => {
    const interceptor = new TenantInterceptor();
    const handler = { handle: () => of('value') };

    expect(() =>
      interceptor.intercept(
        createContext(undefined) as never,
        handler as never,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('rejects an invalid company id from the JWT', () => {
    const interceptor = new TenantInterceptor();
    const handler = { handle: () => of('value') };

    expect(() =>
      interceptor.intercept(
        createContext({ companyId: 'not-a-uuid' }) as never,
        handler as never,
      ),
    ).toThrow(UnauthorizedException);
  });
});
