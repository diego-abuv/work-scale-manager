import { describe, expect, it, vi } from 'vitest';
import {
  CannotBlockSelfError,
  UserNotFoundError,
} from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { BlockUserUseCase } from './block-user.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const ADMIN_ID = 'a03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

function createUser(isActive = true): User {
  return User.create({
    id: USER_ID,
    email: 'ana@acme.com',
    passwordHash: 'hash',
    role: 'HR',
    isActive,
  });
}

function setup(user: User | null) {
  const repo = {
    findById: vi.fn().mockResolvedValue(user),
    update: vi
      .fn()
      .mockImplementation((updated: User) => Promise.resolve(updated)),
  } as unknown as IUserRepository;
  const refreshRepo = {
    revokeAllForUser: vi.fn().mockResolvedValue(undefined),
  } as unknown as IRefreshTokenRepository;
  return {
    repo,
    refreshRepo,
    useCase: new BlockUserUseCase(repo, refreshRepo),
  };
}

describe('BlockUserUseCase', () => {
  it('blocks the user and revokes all refresh tokens', async () => {
    const { repo, refreshRepo, useCase } = setup(createUser());

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      actorId: ADMIN_ID,
      userId: USER_ID,
    });

    expect(result.isActive).toBe(false);
    expect(repo.update).toHaveBeenCalled();
    expect(refreshRepo.revokeAllForUser).toHaveBeenCalledWith(USER_ID);
  });

  it('is idempotent for an already blocked user', async () => {
    const { useCase } = setup(createUser(false));

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      actorId: ADMIN_ID,
      userId: USER_ID,
    });

    expect(result.isActive).toBe(false);
  });

  it('rejects blocking yourself', async () => {
    const { repo, useCase } = setup(createUser());

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        actorId: USER_ID,
        userId: USER_ID,
      }),
    ).rejects.toThrow(CannotBlockSelfError);
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it('rejects an unknown user', async () => {
    const { useCase } = setup(null);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        actorId: ADMIN_ID,
        userId: USER_ID,
      }),
    ).rejects.toThrow(UserNotFoundError);
  });
});
