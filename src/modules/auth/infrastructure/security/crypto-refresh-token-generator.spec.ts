import { describe, expect, it } from 'vitest';
import { CryptoRefreshTokenGenerator } from './crypto-refresh-token-generator.js';

describe('CryptoRefreshTokenGenerator', () => {
  it('generates a token whose hash verifies it', () => {
    const generator = new CryptoRefreshTokenGenerator();

    const { token, tokenHash } = generator.generate();

    expect(token.length).toBeGreaterThan(0);
    expect(tokenHash).toBe(generator.hash(token));
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('generates a different token on each call', () => {
    const generator = new CryptoRefreshTokenGenerator();

    const first = generator.generate();
    const second = generator.generate();

    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it('hashes deterministically', () => {
    const generator = new CryptoRefreshTokenGenerator();

    expect(generator.hash('token')).toBe(generator.hash('token'));
    expect(generator.hash('token')).not.toBe(generator.hash('other-token'));
  });
});
