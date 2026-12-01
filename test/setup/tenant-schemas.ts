import { Client } from 'pg';

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

export async function dropTenantSchemas(
  connectionString = process.env.DATABASE_URL,
): Promise<void> {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to clean tenant schemas');
  }

  const client = new Client({ connectionString });

  await client.connect();

  try {
    const result = await client.query<{ nspname: string }>(
      "SELECT nspname FROM pg_namespace WHERE starts_with(nspname, 'tenant_')",
    );

    for (const row of result.rows) {
      await client.query(
        `DROP SCHEMA IF EXISTS ${quoteIdentifier(row.nspname)} CASCADE`,
      );
    }
  } finally {
    await client.end();
  }
}
