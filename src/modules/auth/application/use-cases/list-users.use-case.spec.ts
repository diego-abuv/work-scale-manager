import { describe, expect, it, vi } from 'vitest';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { ListUsersUseCase } from './list-users.use-case.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

describe('ListUsersUseCase', () => {
  it('lists users of the tenant', async () => {
    const user = User.create({
      id: 'd03843c5-1913-429f-9c46-574ecf64737f',
      email: 'ana@acme.com',
      passwordHash: 'hash',
      role: 'HR',
    });
    const repo = {
      findAll: vi.fn().mockResolvedValue([user]),
    } as unknown as IUserRepository;
    const useCase = new ListUsersUseCase(repo);

    const result = await useCase.execute({ companyId: COMPANY_ID });

    expect(result).toEqual([user]);
    expect(repo.findAll).toHaveBeenCalledWith();
  });

  it('rejects an invalid company id', async () => {
    const repo = {
      findAll: vi.fn(),
    } as unknown as IUserRepository;
    const useCase = new ListUsersUseCase(repo);

    await expect(
      useCase.execute({ companyId: 'not-a-uuid' }),
    ).rejects.toThrow();
    expect(repo.findAll).not.toHaveBeenCalled();
  });
});
