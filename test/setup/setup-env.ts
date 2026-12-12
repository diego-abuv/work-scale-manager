import { resolveTestDatabaseUrl } from './test-env.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = resolveTestDatabaseUrl();
process.env.JWT_SECRET ??= 'test-jwt-secret-with-at-least-32-chars';
process.env.JWT_EXPIRES_IN ??= '1h';
process.env.JWT_REFRESH_EXPIRES_IN ??= '7d';
process.env.ADMIN_API_KEY ??= 'test-admin-key-1234';
process.env.AUTH_LOGIN_RATE_LIMIT ??= '10000';
process.env.AUTH_REFRESH_RATE_LIMIT ??= '10000';
process.env.AUTO_REPROVISION_ON_BOOT ??= 'false';
process.env.REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS ??= '0';
