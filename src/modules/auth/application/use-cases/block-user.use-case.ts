import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import {
  CannotBlockSelfError,
  UserNotFoundError,
} from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../domain/refresh-token.repository.port.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { BlockUserCommand } from '../commands/block-user.command.js';

@Injectable()
export class BlockUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
  ) {}

  async execute(command: BlockUserCommand): Promise<User> {
    TenantSchema.fromCompanyId(command.companyId);
    if (command.actorId === command.userId) {
      throw new CannotBlockSelfError();
    }

    return TenantContext.run({ companyId: command.companyId }, async () => {
      const user = await this.repo.findById(command.userId);

      if (!user) {
        throw new UserNotFoundError();
      }

      user.block();
      const updated = await this.repo.update(user);
      await this.refreshRepo.revokeAllForUser(user.id);

      return updated;
    });
  }
}
