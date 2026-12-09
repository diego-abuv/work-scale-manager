const DEFAULT_PORT = 3500;
const DEFAULT_NODE_ENV = 'development';
const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;
const SCHEMA_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;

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
    ...(tenantMigrationSchema === undefined
      ? {}
      : { TENANT_MIGRATION_SCHEMA: tenantMigrationSchema }),
  };
}
