import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import {
  UserEmailTakenError,
  UserInvalidPasswordError,
} from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import { PASSWORD_HASHER } from '../../domain/password-hasher.port.js';
import { passwordPolicyViolations } from '../../domain/password-policy.js';
import { User } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { CreateUserCommand } from '../commands/create-user.command.js';

@Injectable()
export class CreateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: IPasswordHasher,
  ) {}

  async execute(command: CreateUserCommand): Promise<User> {
    TenantSchema.fromCompanyId(command.companyId);

    const violations = passwordPolicyViolations(command.password);

    if (violations.length > 0) {
      throw new UserInvalidPasswordError(violations);
    }

    const email = command.email.trim().toLowerCase();

    return TenantContext.run({ companyId: command.companyId }, async () => {
      const existing = await this.repo.findByEmail(email);

      if (existing) {
        throw new UserEmailTakenError();
      }

      const passwordHash = await this.hasher.hash(command.password);
      const user = User.create({
        id: randomUUID(),
        email,
        passwordHash,
        role: command.role,
        employeeId: command.employeeId ?? null,
      });

      return this.repo.create(user);
    });
  }
}
