import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { ListUsersCommand } from '../commands/list-users.command.js';

@Injectable()
export class ListUsersUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
  ) {}

  async execute(command: ListUsersCommand): Promise<User[]> {
    TenantSchema.fromCompanyId(command.companyId);

    return TenantContext.run({ companyId: command.companyId }, async () =>
      this.repo.findAll(),
    );
  }
}
