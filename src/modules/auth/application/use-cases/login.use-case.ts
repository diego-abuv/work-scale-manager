import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { isTenantSchemaOutdatedError } from '../../../../shared/tenant/tenant-schema-outdated.js';
import { InvalidCredentialsError } from '../../domain/errors/auth.errors.js';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';
import {
  DUMMY_PASSWORD_HASH,
  PASSWORD_HASHER,
} from '../../domain/password-hasher.port.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import type { IRefreshTokenGenerator } from '../../domain/refresh-token-generator.port.js';
import {
  REFRESH_TOKEN_GENERATOR,
  REFRESH_TOKEN_TTL_MS,
} from '../../domain/refresh-token-generator.port.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../domain/refresh-token.repository.port.js';
import type {
  AuthTokenPayload,
  ITokenIssuer,
} from '../../domain/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../domain/token-issuer.port.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';
import { CompanyStatus } from '../../../companies/domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../../companies/domain/company.repository.port.js';
import type { LoginCommand } from '../commands/login.command.js';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class LoginUseCase {
  private readonly logger = new Logger(LoginUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: IPasswordHasher,
    @Inject(TOKEN_ISSUER) private readonly issuer: ITokenIssuer,
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
    @Inject(REFRESH_TOKEN_GENERATOR)
    private readonly generator: IRefreshTokenGenerator,
    @Inject(REFRESH_TOKEN_TTL_MS) private readonly refreshTtlMs: number,
    @Inject(COMPANY_REPOSITORY)
    private readonly companyRepo: ICompanyRepository,
  ) {}

  async execute(command: LoginCommand): Promise<LoginResult> {
    TenantSchema.fromCompanyId(command.companyId);
    const email = command.email.trim().toLowerCase();

    const company = await this.companyRepo.findById(command.companyId);

    if (!company || company.status !== CompanyStatus.ACTIVE) {
      await this.hasher.compare(command.password, DUMMY_PASSWORD_HASH);
      throw new InvalidCredentialsError();
    }

    try {
      return await TenantContext.run(
        { companyId: command.companyId },
        async () => {
          const user = await this.repo.findByEmail(email);

          if (!user) {
            await this.hasher.compare(command.password, DUMMY_PASSWORD_HASH);
            throw new InvalidCredentialsError();
          }

          const matches = await this.hasher.compare(
            command.password,
            user.passwordHash,
          );

          if (!matches || !user.isActive) {
            throw new InvalidCredentialsError();
          }

          const payload: AuthTokenPayload = {
            userId: user.id,
            companyId: command.companyId,
            email: user.email,
            role: user.role,
          };
          const accessToken = await this.issuer.sign(payload);

          const pair = this.generator.generate();
          const refreshToken = RefreshToken.create({
            id: randomUUID(),
            userId: user.id,
            tokenHash: pair.tokenHash,
            expiresAt: new Date(Date.now() + this.refreshTtlMs),
          });
          await this.refreshRepo.create(refreshToken);

          return {
            accessToken,
            refreshToken: pair.token,
          };
        },
      );
    } catch (error) {
      if (isTenantSchemaOutdatedError(error)) {
        this.logger.warn(
          `Login rejected for outdated tenant schema (company ${command.companyId})`,
        );
        throw new InvalidCredentialsError();
      }

      throw error;
    }
  }
}
