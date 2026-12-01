import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const FALLBACK_DATABASE_URL = 'postgresql://localhost:5432/workscale';

function tenantDatabaseUrl(): string {
  const url = new URL(process.env.DATABASE_URL ?? FALLBACK_DATABASE_URL);
  url.searchParams.set(
    'schema',
    process.env.TENANT_MIGRATION_SCHEMA ?? 'tenant_dev',
  );
  return url.toString();
}

export default defineConfig({
  schema: 'prisma/tenant/schema.prisma',
  migrations: {
    path: 'prisma/tenant/migrations',
  },
  datasource: {
    url: tenantDatabaseUrl(),
  },
});
