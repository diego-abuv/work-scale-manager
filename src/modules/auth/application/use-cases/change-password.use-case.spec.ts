import { describe, expect, it, vi } from 'vitest';
import {
  InvalidCredentialsError,
  UserInvalidPasswordError,
} from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import { User } from '../../domain/user.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { ChangePasswordUseCase } from './change-password.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

function setup(matches: boolean, user: User | null = null) {
  const existing =
    user ??
    User.create({
      id: USER_ID,
      email: 'ana@acme.com',
      passwordHash: 'old-hash',
      role: 'HR',
    });
  const repo = {
    findById: vi.fn().mockResolvedValue(existing),
    update: vi
      .fn()
      .mockImplementation((updated: User) => Promise.resolve(updated)),
  } as unknown as IUserRepository;
  const hasher = {
    hash: vi.fn().mockResolvedValue('new-hash'),
    compare: vi.fn().mockResolvedValue(matches),
  } as unknown as IPasswordHasher;
  const refreshRepo = {
    revokeAllForUser: vi.fn().mockResolvedValue(undefined),
  } as unknown as IRefreshTokenRepository;
  return {
    repo,
    hasher,
    refreshRepo,
    user: existing,
    useCase: new ChangePasswordUseCase(repo, hasher, refreshRepo),
  };
}

describe('ChangePasswordUseCase', () => {
  it('changes the password and revokes all refresh tokens', async () => {
    const { repo, refreshRepo, user, useCase } = setup(true);

    await useCase.execute({
      companyId: COMPANY_ID,
      userId: USER_ID,
      currentPassword: 'Secret123!',
      newPassword: 'New-secret123!',
    });

    expect(user.passwordHash).toBe('new-hash');
    expect(repo.update).toHaveBeenCalledWith(user);
    expect(refreshRepo.revokeAllForUser).toHaveBeenCalledWith(USER_ID);
  });

  it('rejects a wrong current password', async () => {
    const { repo, refreshRepo, useCase } = setup(false);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        userId: USER_ID,
        currentPassword: 'wrong-password',
        newPassword: 'New-secret123!',
      }),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(repo.update).not.toHaveBeenCalled();
    expect(refreshRepo.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('rejects a short new password', async () => {
    const { repo, useCase } = setup(true);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        userId: USER_ID,
        currentPassword: 'Secret123!',
        newPassword: 'short',
      }),
    ).rejects.toThrow(UserInvalidPasswordError);
    expect(repo.findById).not.toHaveBeenCalled();
  });
});
