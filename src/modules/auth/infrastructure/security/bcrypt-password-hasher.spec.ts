import { describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from './bcrypt-password-hasher.js';

describe('BcryptPasswordHasher', () => {
  it('hashes a password and verifies it', async () => {
    const hasher = new BcryptPasswordHasher();

    const hash = await hasher.hash('Secret123!');

    expect(hash).not.toBe('Secret123!');
    await expect(hasher.compare('Secret123!', hash)).resolves.toBe(true);
    await expect(hasher.compare('wrong', hash)).resolves.toBe(false);
  });

  it('produces a different hash for the same password', async () => {
    const hasher = new BcryptPasswordHasher();

    const first = await hasher.hash('Secret123!');
    const second = await hasher.hash('Secret123!');

    expect(first).not.toBe(second);
  });
});
