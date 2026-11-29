import { config } from 'dotenv';
import { resolve } from 'node:path';

let loaded = false;

function loadTestEnv(): void {
  if (loaded) return;
  config({ path: resolve(process.cwd(), '.env.test'), quiet: true });
  loaded = true;
}

export function resolveTestDatabaseUrl(): string {
  loadTestEnv();

  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is required. Copy .env.test.example to .env.test.',
    );
  }

  return validateTestDatabaseUrl(url);
}

export function validateTestDatabaseUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use the postgres protocol.');
  }

  const database = databaseNameFromUrl(url);
  if (!/^[a-z0-9_]+_test$/.test(database)) {
    throw new Error(
      `Refusing to run E2E against "${database}": database name must end with _test.`,
    );
  }

  return url;
}

export function databaseNameFromUrl(url: string): string {
  const parsed = new URL(url);
  return decodeURIComponent(parsed.pathname.replace(/^\//, ''));
}

export function adminDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  parsed.pathname = '/postgres';
  return parsed.toString();
}
