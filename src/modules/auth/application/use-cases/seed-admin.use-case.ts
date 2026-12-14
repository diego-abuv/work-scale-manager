import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { isTenantSchemaOutdatedError } from '../../../../shared/tenant/tenant-schema-outdated.js';
import {
  TenantNotProvisionedError,
  UserEmailTakenError,
} from '../../domain/errors/auth.errors.js';
import type { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { SeedAdminCommand } from '../commands/seed-admin.command.js';
import { CreateUserUseCase } from './create-user.use-case.js';

export interface SeedAdminResult {
  created: boolean;
  user: User;
}

@Injectable()
export class SeedAdminUseCase {
  constructor(
    private readonly createUserUseCase: CreateUserUseCase,
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
  ) {}

  async execute(command: SeedAdminCommand): Promise<SeedAdminResult> {
    TenantSchema.fromCompanyId(command.companyId);

    try {
      return await TenantContext.run(
        { companyId: command.companyId },
        async () => {
          try {
            const user = await this.createUserUseCase.execute({
              companyId: command.companyId,
              email: command.email,
              password: command.password,
              role: 'ADMIN',
            });

            return { created: true, user };
          } catch (error) {
            if (!(error instanceof UserEmailTakenError)) {
              throw error;
            }

            const existing = await this.repo.findByEmail(
              command.email.trim().toLowerCase(),
            );

            if (!existing) {
              throw error;
            }

            return { created: false, user: existing };
          }
        },
      );
    } catch (error) {
      if (isTenantSchemaOutdatedError(error)) {
        throw new TenantNotProvisionedError();
      }

      throw error;
    }
  }
}
