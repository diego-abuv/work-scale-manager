import { resolveTestDatabaseUrl } from './test-env.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = resolveTestDatabaseUrl();
