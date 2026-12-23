import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation.js';

const VALID_DATABASE_URL =
  'postgresql://workscale:secret@localhost:5432/workscale';
const VALID_JWT_SECRET = 'a'.repeat(32);
const VALID_ADMIN_API_KEY = 'b'.repeat(16);

function validConfig(): Record<string, unknown> {
  return {
    DATABASE_URL: VALID_DATABASE_URL,
    JWT_SECRET: VALID_JWT_SECRET,
    ADMIN_API_KEY: VALID_ADMIN_API_KEY,
  };
}

describe('validateEnv', () => {
  it('returns parsed values with defaults', () => {
    const result = validateEnv(validConfig());

    expect(result).toMatchObject({
      DATABASE_URL: VALID_DATABASE_URL,
      PORT: 3500,
      TRUST_PROXY: false,
      NODE_ENV: 'development',
      JWT_EXPIRES_IN: '1h',
      JWT_REFRESH_EXPIRES_IN: '7d',
      AUTH_LOGIN_RATE_LIMIT: 10,
      AUTH_REFRESH_RATE_LIMIT: 30,
      AUTH_RATE_LIMIT_TTL_SECONDS: 60,
      AUTO_REPROVISION_ON_BOOT: true,
      TENANT_POOL_MAX: 5,
      TENANT_CLIENT_CACHE_MAX: 10,
      REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS: 24,
      REFRESH_TOKEN_RETENTION_DAYS: 30,
    });
    expect(result.TENANT_MIGRATION_SCHEMA).toBeUndefined();
  });

  it('parses provided values', () => {
    const result = validateEnv({
      ...validConfig(),
      PORT: '8080',
      TRUST_PROXY: 'true',
      NODE_ENV: 'production',
      TENANT_MIGRATION_SCHEMA: 'tenant_dev',
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '14d',
    });

    expect(result).toMatchObject({
      PORT: 8080,
      TRUST_PROXY: true,
      NODE_ENV: 'production',
      TENANT_MIGRATION_SCHEMA: 'tenant_dev',
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '14d',
    });
  });

  it('accepts postgres protocol', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgres://localhost:5432/workscale',
        JWT_SECRET: VALID_JWT_SECRET,
        ADMIN_API_KEY: VALID_ADMIN_API_KEY,
      }),
    ).not.toThrow();
  });

  it('requires JWT_SECRET with at least 32 characters', () => {
    expect(() => validateEnv({ DATABASE_URL: VALID_DATABASE_URL })).toThrow(
      /JWT_SECRET/,
    );
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: 'short',
        ADMIN_API_KEY: VALID_ADMIN_API_KEY,
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('requires ADMIN_API_KEY with at least 16 characters', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: VALID_JWT_SECRET,
      }),
    ).toThrow(/ADMIN_API_KEY/);
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: VALID_JWT_SECRET,
        ADMIN_API_KEY: 'short',
      }),
    ).toThrow(/ADMIN_API_KEY/);
  });

  it('rejects invalid JWT_EXPIRES_IN', () => {
    expect(() =>
      validateEnv({ ...validConfig(), JWT_EXPIRES_IN: 'tomorrow' }),
    ).toThrow(/JWT_EXPIRES_IN/);
    expect(() =>
      validateEnv({ ...validConfig(), JWT_EXPIRES_IN: '1' }),
    ).toThrow(/JWT_EXPIRES_IN/);
  });

  it('rejects invalid JWT_REFRESH_EXPIRES_IN', () => {
    expect(() =>
      validateEnv({ ...validConfig(), JWT_REFRESH_EXPIRES_IN: 'tomorrow' }),
    ).toThrow(/JWT_REFRESH_EXPIRES_IN/);
    expect(() =>
      validateEnv({ ...validConfig(), JWT_REFRESH_EXPIRES_IN: '1' }),
    ).toThrow(/JWT_REFRESH_EXPIRES_IN/);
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

  it('parses auth rate limit settings and rejects invalid ones', () => {
    expect(
      validateEnv({
        ...validConfig(),
        AUTH_LOGIN_RATE_LIMIT: '5',
        AUTH_REFRESH_RATE_LIMIT: '15',
        AUTH_RATE_LIMIT_TTL_SECONDS: '120',
      }),
    ).toMatchObject({
      AUTH_LOGIN_RATE_LIMIT: 5,
      AUTH_REFRESH_RATE_LIMIT: 15,
      AUTH_RATE_LIMIT_TTL_SECONDS: 120,
    });
    expect(() =>
      validateEnv({ ...validConfig(), AUTH_LOGIN_RATE_LIMIT: '0' }),
    ).toThrow(/AUTH_LOGIN_RATE_LIMIT/);
    expect(() =>
      validateEnv({ ...validConfig(), AUTH_REFRESH_RATE_LIMIT: 'many' }),
    ).toThrow(/AUTH_REFRESH_RATE_LIMIT/);
    expect(() =>
      validateEnv({ ...validConfig(), AUTH_RATE_LIMIT_TTL_SECONDS: '-1' }),
    ).toThrow(/AUTH_RATE_LIMIT_TTL_SECONDS/);
  });

  it('parses AUTO_REPROVISION_ON_BOOT and rejects invalid values', () => {
    expect(
      validateEnv({ ...validConfig(), AUTO_REPROVISION_ON_BOOT: 'false' })
        .AUTO_REPROVISION_ON_BOOT,
    ).toBe(false);
    expect(() =>
      validateEnv({ ...validConfig(), AUTO_REPROVISION_ON_BOOT: 'yes' }),
    ).toThrow(/AUTO_REPROVISION_ON_BOOT/);
  });

  it('parses TENANT_POOL_MAX and rejects out-of-range values', () => {
    expect(
      validateEnv({ ...validConfig(), TENANT_POOL_MAX: '3' }).TENANT_POOL_MAX,
    ).toBe(3);
    expect(() =>
      validateEnv({ ...validConfig(), TENANT_POOL_MAX: '0' }),
    ).toThrow(/TENANT_POOL_MAX/);
    expect(() =>
      validateEnv({ ...validConfig(), TENANT_POOL_MAX: '21' }),
    ).toThrow(/TENANT_POOL_MAX/);
  });

  it('parses TENANT_CLIENT_CACHE_MAX and rejects out-of-range values', () => {
    expect(
      validateEnv({ ...validConfig(), TENANT_CLIENT_CACHE_MAX: '25' })
        .TENANT_CLIENT_CACHE_MAX,
    ).toBe(25);
    expect(() =>
      validateEnv({ ...validConfig(), TENANT_CLIENT_CACHE_MAX: '0' }),
    ).toThrow(/TENANT_CLIENT_CACHE_MAX/);
    expect(() =>
      validateEnv({ ...validConfig(), TENANT_CLIENT_CACHE_MAX: '1001' }),
    ).toThrow(/TENANT_CLIENT_CACHE_MAX/);
  });

  it('parses refresh token cleanup settings and rejects invalid ones', () => {
    expect(
      validateEnv({
        ...validConfig(),
        REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS: '0',
        REFRESH_TOKEN_RETENTION_DAYS: '7',
      }),
    ).toMatchObject({
      REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS: 0,
      REFRESH_TOKEN_RETENTION_DAYS: 7,
    });
    expect(() =>
      validateEnv({
        ...validConfig(),
        REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS: '721',
      }),
    ).toThrow(/REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS/);
    expect(() =>
      validateEnv({ ...validConfig(), REFRESH_TOKEN_RETENTION_DAYS: '0' }),
    ).toThrow(/REFRESH_TOKEN_RETENTION_DAYS/);
  });

  it('aggregates multiple errors', () => {
    expect(() => validateEnv({ PORT: 'abc' })).toThrow(
      /DATABASE_URL[\s\S]*PORT/,
    );
  });
});
