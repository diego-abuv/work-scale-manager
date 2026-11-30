import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation.js';

const VALID_DATABASE_URL =
  'postgresql://workscale:secret@localhost:5432/workscale';

describe('validateEnv', () => {
  it('returns parsed values with defaults', () => {
    const result = validateEnv({ DATABASE_URL: VALID_DATABASE_URL });

    expect(result).toMatchObject({
      DATABASE_URL: VALID_DATABASE_URL,
      PORT: 3500,
      TRUST_PROXY: false,
      NODE_ENV: 'development',
    });
    expect(result.TENANT_MIGRATION_SCHEMA).toBeUndefined();
  });

  it('parses provided values', () => {
    const result = validateEnv({
      DATABASE_URL: VALID_DATABASE_URL,
      PORT: '8080',
      TRUST_PROXY: 'true',
      NODE_ENV: 'production',
      TENANT_MIGRATION_SCHEMA: 'tenant_dev',
    });

    expect(result).toMatchObject({
      PORT: 8080,
      TRUST_PROXY: true,
      NODE_ENV: 'production',
      TENANT_MIGRATION_SCHEMA: 'tenant_dev',
    });
  });

  it('accepts postgres protocol', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: 'postgres://localhost:5432/workscale' }),
    ).not.toThrow();
  });

  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects invalid DATABASE_URL', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: 'mysql://localhost:3306/workscale' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects malformed DATABASE_URL', () => {
    expect(() => validateEnv({ DATABASE_URL: 'not-a-url' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects invalid PORT', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: VALID_DATABASE_URL, PORT: 'abc' }),
    ).toThrow(/PORT/);
    expect(() =>
      validateEnv({ DATABASE_URL: VALID_DATABASE_URL, PORT: '0' }),
    ).toThrow(/PORT/);
    expect(() =>
      validateEnv({ DATABASE_URL: VALID_DATABASE_URL, PORT: '70000' }),
    ).toThrow(/PORT/);
  });

  it('rejects invalid TRUST_PROXY', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: VALID_DATABASE_URL, TRUST_PROXY: 'yes' }),
    ).toThrow(/TRUST_PROXY/);
  });

  it('rejects invalid NODE_ENV', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: VALID_DATABASE_URL, NODE_ENV: 'staging' }),
    ).toThrow(/NODE_ENV/);
  });

  it('rejects invalid TENANT_MIGRATION_SCHEMA', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_DATABASE_URL,
        TENANT_MIGRATION_SCHEMA: 'tenant-dev',
      }),
    ).toThrow(/TENANT_MIGRATION_SCHEMA/);
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_DATABASE_URL,
        TENANT_MIGRATION_SCHEMA: '1tenant',
      }),
    ).toThrow(/TENANT_MIGRATION_SCHEMA/);
  });

  it('aggregates multiple errors', () => {
    expect(() => validateEnv({ PORT: 'abc' })).toThrow(
      /DATABASE_URL[\s\S]*PORT/,
    );
  });
});
