import { describe, expect, it, vi } from 'vitest';
import {
  CannotDeleteSelfError,
  UserNotFoundError,
} from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { DeleteUserUseCase } from './delete-user.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const ADMIN_ID = 'a03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

function setup(user: User | null) {
  const repo = {
    findById: vi.fn().mockResolvedValue(user),
    delete: vi.fn().mockResolvedValue(undefined),
  } as unknown as IUserRepository;
  return { repo, useCase: new DeleteUserUseCase(repo) };
}

describe('DeleteUserUseCase', () => {
  it('deletes the user', async () => {
    const user = User.create({
      id: USER_ID,
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
    });
    const { repo, useCase } = setup(user);

    await useCase.execute({
      companyId: COMPANY_ID,
      actorId: ADMIN_ID,
      userId: USER_ID,
    });

    expect(repo.delete).toHaveBeenCalledWith(USER_ID);
  });

  it('rejects deleting yourself', async () => {
    const { repo, useCase } = setup(null);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        actorId: USER_ID,
        userId: USER_ID,
      }),
    ).rejects.toThrow(CannotDeleteSelfError);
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
