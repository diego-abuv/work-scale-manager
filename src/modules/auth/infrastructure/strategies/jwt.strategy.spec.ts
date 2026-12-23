import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { JwtStrategy } from './jwt.strategy.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

function createUser(isActive = true): User {
  return User.create({
    id: USER_ID,
    email: 'ana@acme.com',
    passwordHash: 'hash',
    role: 'ADMIN',
    isActive,
  });
}

function createStrategy(user: User | null = createUser()): {
  strategy: JwtStrategy;
  repo: IUserRepository;
} {
  const config = {
    get: () => 'test-jwt-secret-that-is-long-enough',
    getOrThrow: () => 'test-jwt-secret-that-is-long-enough',
  } as unknown as ConfigService;
  const repo = {
    findById: vi.fn().mockResolvedValue(user),
  } as unknown as IUserRepository;
  return { strategy: new JwtStrategy(config, repo), repo };
}

const PAYLOAD = {
  sub: USER_ID,
  companyId: COMPANY_ID,
  email: 'old@acme.com',
  role: 'HR',
};

describe('JwtStrategy', () => {
  it('maps a valid payload using current email and role from the database', async () => {
    const { strategy, repo } = createStrategy();

    await expect(strategy.validate(PAYLOAD)).resolves.toEqual({
      userId: USER_ID,
      companyId: COMPANY_ID,
      email: 'ana@acme.com',
      role: 'ADMIN',
      employeeId: null,
    });
    expect(repo.findById).toHaveBeenCalledWith(USER_ID);
  });

  it('rejects a blocked user', async () => {
    const { strategy } = createStrategy(createUser(false));

    await expect(strategy.validate(PAYLOAD)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a deleted user', async () => {
    const { strategy } = createStrategy(null);

    await expect(strategy.validate(PAYLOAD)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each(['P2021', 'P2022'])(
    'rejects when the tenant schema is outdated (%s)',
    async (code) => {
      const { strategy, repo } = createStrategy();
      vi.mocked(repo.findById).mockRejectedValue({ code });

      await expect(strategy.validate(PAYLOAD)).rejects.toThrow(
        UnauthorizedException,
      );
    },
  );

  it('propagates unexpected repository errors', async () => {
    const { strategy, repo } = createStrategy();
    const failure = new Error('connection refused');
    vi.mocked(repo.findById).mockRejectedValue(failure);

    await expect(strategy.validate(PAYLOAD)).rejects.toBe(failure);
  });

  it('rejects a payload with an invalid role', async () => {
    const { strategy } = createStrategy();

    await expect(
      strategy.validate({ ...PAYLOAD, role: 'SUPERADMIN' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a payload with an invalid subject', async () => {
    const { strategy } = createStrategy();

    await expect(
      strategy.validate({ ...PAYLOAD, sub: 'not-a-uuid' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a payload with a non-UUID company id as unauthorized', async () => {
    const { strategy, repo } = createStrategy();

    await expect(
      strategy.validate({ ...PAYLOAD, companyId: 'not-a-uuid' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it('rejects a payload missing the subject', async () => {
    const { strategy } = createStrategy();

    await expect(
      strategy.validate({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        role: 'HR',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
