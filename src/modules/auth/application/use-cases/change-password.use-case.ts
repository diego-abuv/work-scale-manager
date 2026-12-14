import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import {
  InvalidCredentialsError,
  UserInvalidPasswordError,
} from '../../domain/errors/auth.errors.js';
import { passwordPolicyViolations } from '../../domain/password-policy.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import { PASSWORD_HASHER } from '../../domain/password-hasher.port.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../domain/refresh-token.repository.port.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { ChangePasswordCommand } from '../commands/change-password.command.js';

@Injectable()
export class ChangePasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: IPasswordHasher,
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
  ) {}

  async execute(command: ChangePasswordCommand): Promise<void> {
    TenantSchema.fromCompanyId(command.companyId);

    const violations = passwordPolicyViolations(command.newPassword);

    if (violations.length > 0) {
      throw new UserInvalidPasswordError(violations);
    }

    await TenantContext.run({ companyId: command.companyId }, async () => {
      const user = await this.repo.findById(command.userId);

      if (!user) {
        throw new InvalidCredentialsError();
      }

      const matches = await this.hasher.compare(
        command.currentPassword,
        user.passwordHash,
      );

      if (!matches) {
        throw new InvalidCredentialsError();
      }

      user.changePasswordHash(await this.hasher.hash(command.newPassword));
      await this.repo.update(user);
      await this.refreshRepo.revokeAllForUser(user.id);
    });
  }
}
