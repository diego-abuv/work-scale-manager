import { describe, expect, it } from 'vitest';
import { isTenantTableNotFoundError } from './tenant-table-not-found.js';

describe('isTenantTableNotFoundError', () => {
  it('detects the Prisma table-not-found code', () => {
    expect(isTenantTableNotFoundError({ code: 'P2021' })).toBe(true);
  });

  it('rejects other error codes', () => {
    expect(isTenantTableNotFoundError({ code: 'P2025' })).toBe(false);
  });

  it('rejects non-object values', () => {
    expect(isTenantTableNotFoundError(new Error('boom'))).toBe(false);
    expect(isTenantTableNotFoundError(null)).toBe(false);
    expect(isTenantTableNotFoundError('P2021')).toBe(false);
  });
});
