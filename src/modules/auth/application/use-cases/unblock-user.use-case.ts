import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { UserNotFoundError } from '../../domain/errors/auth.errors.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { UnblockUserCommand } from '../commands/unblock-user.command.js';

@Injectable()
export class UnblockUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
  ) {}

  async execute(command: UnblockUserCommand): Promise<User> {
    TenantSchema.fromCompanyId(command.companyId);
    return TenantContext.run({ companyId: command.companyId }, async () => {
      const user = await this.repo.findById(command.userId);

      if (!user) {
        throw new UserNotFoundError();
      }

      user.unblock();
      const updated = await this.repo.update(user);

      return updated;
    });
  }
}
