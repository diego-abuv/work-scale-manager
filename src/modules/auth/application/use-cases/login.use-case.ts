import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { InvalidCredentialsError } from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import { PASSWORD_HASHER } from '../../domain/password-hasher.port.js';
import type {
  AuthTokenPayload,
  ITokenIssuer,
} from '../../domain/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../domain/token-issuer.port.js';
import type { UserRole } from '../../domain/user.entity.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import type { LoginCommand } from '../commands/login.command.js';

export interface LoginResult {
  accessToken: string;
  user: {
    id: string;
    email: string;
    role: UserRole;
    companyId: string;
  };
}

@Injectable()
export class LoginUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: IPasswordHasher,
    @Inject(TOKEN_ISSUER) private readonly issuer: ITokenIssuer,
  ) {}

  async execute(command: LoginCommand): Promise<LoginResult> {
    TenantSchema.fromCompanyId(command.companyId);
    const email = command.email.trim().toLowerCase();

    return TenantContext.run({ companyId: command.companyId }, async () => {
      const user = await this.repo.findByEmail(email);

      if (!user) {
        throw new InvalidCredentialsError();
      }

      const matches = await this.hasher.compare(
        command.password,
        user.passwordHash,
      );

      if (!matches) {
        throw new InvalidCredentialsError();
      }

      const payload: AuthTokenPayload = {
        userId: user.id,
        companyId: command.companyId,
        email: user.email,
        role: user.role,
      };
      const accessToken = await this.issuer.sign(payload);

      return {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          companyId: command.companyId,
        },
      };
    });
  }
}
