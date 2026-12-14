import { describe, expect, it } from 'vitest';
import { isTenantSchemaOutdatedError } from './tenant-schema-outdated.js';

describe('isTenantSchemaOutdatedError', () => {
  it.each(['P2021', 'P2022'])(
    'detects the Prisma outdated-schema code %s',
    (code) => {
      expect(isTenantSchemaOutdatedError({ code })).toBe(true);
    },
  );

  it('rejects other error codes', () => {
    expect(isTenantSchemaOutdatedError({ code: 'P2025' })).toBe(false);
  });

  it('rejects non-object values', () => {
    expect(isTenantSchemaOutdatedError(new Error('boom'))).toBe(false);
    expect(isTenantSchemaOutdatedError(null)).toBe(false);
    expect(isTenantSchemaOutdatedError('P2021')).toBe(false);
  });
});
