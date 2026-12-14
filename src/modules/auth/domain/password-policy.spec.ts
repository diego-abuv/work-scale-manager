import { describe, expect, it } from 'vitest';
import { passwordPolicyViolations } from './password-policy.js';

describe('passwordPolicyViolations', () => {
  it('accepts a strong password', () => {
    expect(passwordPolicyViolations('Secret123!')).toEqual([]);
  });

  it('rejects a password shorter than the minimum', () => {
    expect(passwordPolicyViolations('Se1!')).toContain(
      'password must have at least 8 characters',
    );
  });

  it('rejects a password longer than 72 bytes', () => {
    const password = `Aa1!${'x'.repeat(69)}`;

    expect(passwordPolicyViolations(password)).toContain(
      'password must have at most 72 bytes',
    );
  });

  it('measures the maximum in UTF-8 bytes, not characters', () => {
    const password = `Aa1!${'é'.repeat(35)}`;

    expect(password.length).toBeLessThan(72);
    expect(passwordPolicyViolations(password)).toContain(
      'password must have at most 72 bytes',
    );
  });

  it.each([
    ['SECRET123!', 'password must contain a lowercase letter'],
    ['secret123!', 'password must contain an uppercase letter'],
    ['Secret!!xx', 'password must contain a number'],
    ['Secret1234', 'password must contain a special character'],
  ])('rejects %s missing a character class', (password, message) => {
    expect(passwordPolicyViolations(password)).toContain(message);
  });

  it('reports every violated rule at once', () => {
    expect(passwordPolicyViolations('abc')).toEqual([
      'password must have at least 8 characters',
      'password must contain an uppercase letter',
      'password must contain a number',
      'password must contain a special character',
    ]);
  });
});
