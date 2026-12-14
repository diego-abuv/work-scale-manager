import { IsEmail, IsString } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { createGlobalValidationPipe } from './validation-pipe.js';

class SampleDto {
  @IsEmail()
  email!: string;

  @IsString()
  name!: string;
}

describe('createGlobalValidationPipe', () => {
  it('strips properties that are not in the DTO', async () => {
    const pipe = createGlobalValidationPipe();

    const result: unknown = await pipe.transform(
      { email: 'ana@acme.com', name: 'Ana', isAdmin: true },
      { type: 'body', metatype: SampleDto },
    );

    expect(result).toEqual({ email: 'ana@acme.com', name: 'Ana' });
  });

  it('rejects invalid payloads', async () => {
    const pipe = createGlobalValidationPipe();

    await expect(
      pipe.transform(
        { email: 'not-an-email', name: 'Ana' },
        { type: 'body', metatype: SampleDto },
      ),
    ).rejects.toThrow();
  });
});
