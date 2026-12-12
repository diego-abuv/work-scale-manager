import { describe, expect, it, vi } from 'vitest';
import { UserNotFoundError } from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { UnblockUserUseCase } from './unblock-user.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const ADMIN_ID = 'a03843c5-1913-429f-9c46-574ecf64737f';
const USER_ID = 'd03843c5-1913-429f-9c46-574ecf64737f';

describe('UnblockUserUseCase', () => {
  it('unblocks a blocked user', async () => {
    const user = User.create({
      id: USER_ID,
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
      isActive: false,
    });
    const repo = {
      findById: vi.fn().mockResolvedValue(user),
      update: vi
        .fn()
        .mockImplementation((updated: User) => Promise.resolve(updated)),
    } as unknown as IUserRepository;
    const useCase = new UnblockUserUseCase(repo);

    const result = await useCase.execute({
      companyId: COMPANY_ID,
      actorId: ADMIN_ID,
      userId: USER_ID,
    });

    expect(result.isActive).toBe(true);
  });

  it('rejects an unknown user', async () => {
    const repo = {
      findById: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    } as unknown as IUserRepository;
    const useCase = new UnblockUserUseCase(repo);

    await expect(
      useCase.execute({
        companyId: COMPANY_ID,
        actorId: ADMIN_ID,
        userId: USER_ID,
      }),
    ).rejects.toThrow(UserNotFoundError);
  });
});
