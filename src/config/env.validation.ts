const DEFAULT_PORT = 3500;
const DEFAULT_NODE_ENV = 'development';
const DEFAULT_JWT_EXPIRES_IN = '1h';
const DEFAULT_JWT_REFRESH_EXPIRES_IN = '7d';
const MIN_JWT_SECRET_LENGTH = 32;
const MIN_ADMIN_API_KEY_LENGTH = 16;
const JWT_EXPIRES_IN_PATTERN = /^\d+[smhd]$/;
const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;
const SCHEMA_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;
const DEFAULT_AUTH_LOGIN_RATE_LIMIT = 10;
const DEFAULT_AUTH_REFRESH_RATE_LIMIT = 30;
const DEFAULT_AUTH_RATE_LIMIT_TTL_SECONDS = 60;

function asString(value: unknown): string | null {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }

  return null;
}

function isPostgresUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'postgresql:' || url.protocol === 'postgres:') &&
      url.hostname.length > 0
    );
  } catch {
    return false;
  }
}

function parsePort(value: unknown, errors: string[]): number {
  if (value === undefined) return DEFAULT_PORT;

  const text = asString(value);
  const port = Number(text);

  if (
    text === null ||
    !/^\d+$/.test(text) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    errors.push('PORT must be an integer between 1 and 65535');
    return DEFAULT_PORT;
  }

  return port;
}

function parseTrustProxy(value: unknown, errors: string[]): boolean {
  if (value === undefined) return false;

  const text = asString(value);
  if (text !== 'true' && text !== 'false') {
    errors.push('TRUST_PROXY must be either "true" or "false"');
    return false;
  }

  return text === 'true';
}

function parseNodeEnv(value: unknown, errors: string[]): string {
  if (value === undefined) return DEFAULT_NODE_ENV;

  const text = asString(value);
  if (
    text === null ||
    !NODE_ENVIRONMENTS.includes(text as (typeof NODE_ENVIRONMENTS)[number])
  ) {
    errors.push(`NODE_ENV must be one of: ${NODE_ENVIRONMENTS.join(', ')}`);
    return DEFAULT_NODE_ENV;
  }

  return text;
}

function parseJwtSecret(value: unknown, errors: string[]): string | undefined {
  const text = asString(value);
  if (text === null || text.length < MIN_JWT_SECRET_LENGTH) {
    errors.push(
      `JWT_SECRET must be a string with at least ${MIN_JWT_SECRET_LENGTH} characters`,
    );
    return undefined;
  }

  return text;
}

function parseAdminApiKey(
  value: unknown,
  errors: string[],
): string | undefined {
  const text = asString(value);
  if (text === null || text.length < MIN_ADMIN_API_KEY_LENGTH) {
    errors.push(
      `ADMIN_API_KEY must be a string with at least ${MIN_ADMIN_API_KEY_LENGTH} characters`,
    );
    return undefined;
  }

  return text;
}

function parseJwtExpiresIn(value: unknown, errors: string[]): string {
  if (value === undefined) return DEFAULT_JWT_EXPIRES_IN;

  const text = asString(value);
  if (text === null || !JWT_EXPIRES_IN_PATTERN.test(text)) {
    errors.push('JWT_EXPIRES_IN must be a duration like "15m", "1h" or "7d"');
    return DEFAULT_JWT_EXPIRES_IN;
  }

  return text;
}

function parseJwtRefreshExpiresIn(value: unknown, errors: string[]): string {
  if (value === undefined) return DEFAULT_JWT_REFRESH_EXPIRES_IN;

  const text = asString(value);
  if (text === null || !JWT_EXPIRES_IN_PATTERN.test(text)) {
    errors.push(
      'JWT_REFRESH_EXPIRES_IN must be a duration like "15m", "1h" or "7d"',
    );
    return DEFAULT_JWT_REFRESH_EXPIRES_IN;
  }

  return text;
}

function parseTenantMigrationSchema(
  value: unknown,
  errors: string[],
): string | undefined {
  if (value === undefined || value === '') return undefined;

  const text = asString(value);
  if (text === null) {
    errors.push(
      'TENANT_MIGRATION_SCHEMA must be a valid PostgreSQL identifier up to 63 characters',
    );
    return undefined;
  }

  if (!SCHEMA_PATTERN.test(text) || text.startsWith('pg_')) {
    errors.push(
      'TENANT_MIGRATION_SCHEMA must be a valid PostgreSQL identifier up to 63 characters',
    );
  }

  return text;
}

function parseBoundedInteger(
  value: unknown,
  errors: string[],
  name: string,
  defaultValue: number,
  min: number,
  max: number,
): number {
  if (value === undefined) return defaultValue;

  const text = asString(value);
  const parsed = Number(text);

  if (
    text === null ||
    !/^\d+$/.test(text) ||
    !Number.isInteger(parsed) ||
    parsed < min ||
    parsed > max
  ) {
    errors.push(`${name} must be an integer between ${min} and ${max}`);
    return defaultValue;
  }

  return parsed;
}

function parseBooleanFlag(
  value: unknown,
  errors: string[],
  name: string,
  defaultValue: boolean,
): boolean {
  if (value === undefined) return defaultValue;

  const text = asString(value);
  if (text !== 'true' && text !== 'false') {
    errors.push(`${name} must be either "true" or "false"`);
    return defaultValue;
  }

  return text === 'true';
}

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];

  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || !isPostgresUrl(databaseUrl)) {
    errors.push('DATABASE_URL must be a valid PostgreSQL connection URL');
  }

  const port = parsePort(config.PORT, errors);
  const trustProxy = parseTrustProxy(config.TRUST_PROXY, errors);
  const nodeEnv = parseNodeEnv(config.NODE_ENV, errors);
  const jwtSecret = parseJwtSecret(config.JWT_SECRET, errors);
  const adminApiKey = parseAdminApiKey(config.ADMIN_API_KEY, errors);
  const jwtExpiresIn = parseJwtExpiresIn(config.JWT_EXPIRES_IN, errors);
  const jwtRefreshExpiresIn = parseJwtRefreshExpiresIn(
    config.JWT_REFRESH_EXPIRES_IN,
    errors,
  );
  const authLoginRateLimit = parseBoundedInteger(
    config.AUTH_LOGIN_RATE_LIMIT,
    errors,
    'AUTH_LOGIN_RATE_LIMIT',
    DEFAULT_AUTH_LOGIN_RATE_LIMIT,
    1,
    10000,
  );
  const authRefreshRateLimit = parseBoundedInteger(
    config.AUTH_REFRESH_RATE_LIMIT,
    errors,
    'AUTH_REFRESH_RATE_LIMIT',
    DEFAULT_AUTH_REFRESH_RATE_LIMIT,
    1,
    10000,
  );
  const authRateLimitTtlSeconds = parseBoundedInteger(
    config.AUTH_RATE_LIMIT_TTL_SECONDS,
    errors,
    'AUTH_RATE_LIMIT_TTL_SECONDS',
    DEFAULT_AUTH_RATE_LIMIT_TTL_SECONDS,
    1,
    86400,
  );
  const refreshTokenCleanupIntervalHours = parseBoundedInteger(
    config.REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS,
    errors,
    'REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS',
    24,
    0,
    720,
  );
  const refreshTokenRetentionDays = parseBoundedInteger(
    config.REFRESH_TOKEN_RETENTION_DAYS,
    errors,
    'REFRESH_TOKEN_RETENTION_DAYS',
    30,
    1,
    3650,
  );
  const tenantPoolMax = parseBoundedInteger(
    config.TENANT_POOL_MAX,
    errors,
    'TENANT_POOL_MAX',
    5,
    1,
    20,
  );
  const tenantClientCacheMax = parseBoundedInteger(
    config.TENANT_CLIENT_CACHE_MAX,
    errors,
    'TENANT_CLIENT_CACHE_MAX',
    10,
    1,
    1000,
  );
  const autoReprovisionOnBoot = parseBooleanFlag(
    config.AUTO_REPROVISION_ON_BOOT,
    errors,
    'AUTO_REPROVISION_ON_BOOT',
    true,
  );
  const tenantMigrationSchema = parseTenantMigrationSchema(
    config.TENANT_MIGRATION_SCHEMA,
    errors,
  );

  if (errors.length > 0) {
    throw new Error(`Invalid environment variables:\n- ${errors.join('\n- ')}`);
  }

  return {
    ...config,
    PORT: port,
    TRUST_PROXY: trustProxy,
    NODE_ENV: nodeEnv,
    JWT_SECRET: jwtSecret,
    ADMIN_API_KEY: adminApiKey,
    JWT_EXPIRES_IN: jwtExpiresIn,
    JWT_REFRESH_EXPIRES_IN: jwtRefreshExpiresIn,
    AUTH_LOGIN_RATE_LIMIT: authLoginRateLimit,
    AUTH_REFRESH_RATE_LIMIT: authRefreshRateLimit,
    AUTH_RATE_LIMIT_TTL_SECONDS: authRateLimitTtlSeconds,
    AUTO_REPROVISION_ON_BOOT: autoReprovisionOnBoot,
    TENANT_POOL_MAX: tenantPoolMax,
    TENANT_CLIENT_CACHE_MAX: tenantClientCacheMax,
    REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS: refreshTokenCleanupIntervalHours,
    REFRESH_TOKEN_RETENTION_DAYS: refreshTokenRetentionDays,
    ...(tenantMigrationSchema === undefined
      ? {}
      : { TENANT_MIGRATION_SCHEMA: tenantMigrationSchema }),
  };
}
