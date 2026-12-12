import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { AdminApiKeyGuard } from './admin-api-key.guard.js';

function createGuard(adminKey: string | undefined) {
  const config = {
    get: vi.fn().mockReturnValue(adminKey),
  } as unknown as ConfigService;
  return new AdminApiKeyGuard(config);
}

function createContext(headers: Record<string, string>) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  };
}

describe('AdminApiKeyGuard', () => {
  it('allows a request with the configured admin key', () => {
    const guard = createGuard('test-admin-key-1234');

    expect(
      guard.canActivate(
        createContext({ 'x-admin-key': 'test-admin-key-1234' }) as never,
      ),
    ).toBe(true);
  });

  it('denies a request with a wrong key', () => {
    const guard = createGuard('test-admin-key-1234');

    expect(
      guard.canActivate(createContext({ 'x-admin-key': 'wrong' }) as never),
    ).toBe(false);
  });

  it('denies a request without the header', () => {
    const guard = createGuard('test-admin-key-1234');

    expect(guard.canActivate(createContext({}) as never)).toBe(false);
  });

  it('denies every request when no admin key is configured', () => {
    const guard = createGuard(undefined);

    expect(
      guard.canActivate(createContext({ 'x-admin-key': 'anything' }) as never),
    ).toBe(false);
  });
});
