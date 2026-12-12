import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import {
  CannotDeleteSelfError,
  UserNotFoundError,
} from '../../domain/errors/auth.errors.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { DeleteUserCommand } from '../commands/delete-user.command.js';

@Injectable()
export class DeleteUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
  ) {}

  async execute(command: DeleteUserCommand): Promise<void> {
    TenantSchema.fromCompanyId(command.companyId);

    if (command.actorId === command.userId) {
      throw new CannotDeleteSelfError();
    }

    await TenantContext.run({ companyId: command.companyId }, async () => {
      const user = await this.repo.findById(command.userId);

      if (!user) {
        throw new UserNotFoundError();
      }

      await this.repo.delete(user.id);
    });
  }
}
