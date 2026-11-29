import { execFileSync } from 'node:child_process';
import { Client } from 'pg';
import {
  adminDatabaseUrl,
  databaseNameFromUrl,
  resolveTestDatabaseUrl,
} from './test-env.js';

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export default async function setup(): Promise<void> {
  const testDatabaseUrl = resolveTestDatabaseUrl();
  const databaseName = databaseNameFromUrl(testDatabaseUrl);
  const client = new Client({
    connectionString: adminDatabaseUrl(testDatabaseUrl),
  });

  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `PostgreSQL unavailable for E2E. Run "docker compose up -d postgres".\n${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }

  try {
    const existing = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [databaseName],
    );

    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    }
  } finally {
    await client.end();
  }

  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(
    npx,
    [
      '--no-install',
      'prisma',
      'migrate',
      'deploy',
      '--config',
      'prisma7.config.ts',
    ],
    {
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: 'inherit',
    },
  );
}
