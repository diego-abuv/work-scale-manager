import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { IsStrongPassword } from './strong-password.validator.js';

class PasswordDto {
  @IsStrongPassword()
  password: unknown;
}

async function messagesFor(password: unknown): Promise<string[]> {
  const dto = new PasswordDto();
  dto.password = password;
  const errors = await validate(dto);

  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('IsStrongPassword', () => {
  it('accepts a password that satisfies the domain policy', async () => {
    await expect(messagesFor('Secret123!')).resolves.toEqual([]);
  });

  it('reports every violated rule from the domain policy', async () => {
    const messages = await messagesFor('abc');

    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('password must have at least 8 characters');
    expect(messages[0]).toContain('password must contain an uppercase letter');
    expect(messages[0]).toContain('password must contain a number');
    expect(messages[0]).toContain('password must contain a special character');
  });

  it('measures the maximum in UTF-8 bytes, not characters', async () => {
    const messages = await messagesFor(`Aa1!${'é'.repeat(35)}`);

    expect(messages[0]).toContain('password must have at most 72 bytes');
  });

  it('rejects non-string values', async () => {
    const messages = await messagesFor(12345678);

    expect(messages[0]).toContain('must be a strong password');
  });
});
