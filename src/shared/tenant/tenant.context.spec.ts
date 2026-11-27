import { describe, expect, it } from 'vitest';
import { TenantContext } from './tenant.context.js';

describe('TenantContext', () => {
  it('returns undefined outside a tenant context', () => {
    expect(TenantContext.store).toBeUndefined();
  });

  it('exposes the store inside run and restores it afterwards', () => {
    const companyId = TenantContext.run({ companyId: 'company-1' }, () => {
      return TenantContext.store?.companyId;
    });

    expect(companyId).toBe('company-1');
    expect(TenantContext.store).toBeUndefined();
  });

  it('restores the outer context after a nested run', () => {
    TenantContext.run({ companyId: 'outer' }, () => {
      TenantContext.run({ companyId: 'inner' }, () => {
        expect(TenantContext.store?.companyId).toBe('inner');
      });

      expect(TenantContext.store?.companyId).toBe('outer');
    });
  });

  it('isolates concurrent async contexts', async () => {
    const results = await Promise.all([
      TenantContext.run({ companyId: 'company-a' }, async () => {
        await Promise.resolve();
        return TenantContext.store?.companyId;
      }),
      TenantContext.run({ companyId: 'company-b' }, async () => {
        await Promise.resolve();
        return TenantContext.store?.companyId;
      }),
    ]);

    expect(results).toEqual(['company-a', 'company-b']);
  });
});
