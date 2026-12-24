import { describe, expect, it } from 'vitest';
import { isValidCpf, normalizeCpf } from './cpf.js';
describe('cpf', () => {
  it('validates and normalizes', () => {
    expect(normalizeCpf('529.982.247-25')).toBe('52998224725');
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('52998224724')).toBe(false);
    expect(isValidCpf(123)).toBe(false);
  });
});
