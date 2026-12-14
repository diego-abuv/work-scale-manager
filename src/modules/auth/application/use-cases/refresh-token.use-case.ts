import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { isTenantSchemaOutdatedError } from '../../../../shared/tenant/tenant-schema-outdated.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';
import {
  InvalidRefreshTokenError,
  RefreshTokenRevokedError,
} from '../../domain/errors/auth.errors.js';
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
import type { RefreshTokenCommand } from '../commands/refresh-token.command.js';
import type { LoginResult } from './login.use-case.js';

@Injectable()
export class RefreshTokenUseCase {
  private readonly logger = new Logger(RefreshTokenUseCase.name);

  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
    @Inject(USER_REPOSITORY) private readonly userRepo: IUserRepository,
    @Inject(TOKEN_ISSUER) private readonly issuer: ITokenIssuer,
    @Inject(REFRESH_TOKEN_GENERATOR)
    private readonly generator: IRefreshTokenGenerator,
    @Inject(REFRESH_TOKEN_TTL_MS) private readonly refreshTtlMs: number,
  ) {}

  async execute(command: RefreshTokenCommand): Promise<LoginResult> {
    TenantSchema.fromCompanyId(command.companyId);

    try {
      return await TenantContext.run(
        { companyId: command.companyId },
        async () => {
          const tokenHash = this.generator.hash(command.refreshToken);
          const stored = await this.refreshRepo.findByTokenHash(tokenHash);

          if (!stored) {
            throw new InvalidRefreshTokenError();
          }
          if (stored.isRevoked()) {
            await this.refreshRepo.revokeAllForUser(stored.userId);
            throw new RefreshTokenRevokedError();
          }
          if (stored.isExpired()) {
            throw new InvalidRefreshTokenError();
          }

          const user = await this.userRepo.findById(stored.userId);

          if (!user) {
            throw new InvalidRefreshTokenError();
          }
          if (!user.isActive) {
            await this.refreshRepo.revokeAllForUser(user.id);
            throw new InvalidRefreshTokenError();
          }

          stored.revoke();

          const pair = this.generator.generate();
          const replacement = RefreshToken.create({
            id: randomUUID(),
            userId: user.id,
            tokenHash: pair.tokenHash,
            expiresAt: new Date(Date.now() + this.refreshTtlMs),
          });
          const rotated = await this.refreshRepo.rotate(stored, replacement);

          if (!rotated) {
            await this.refreshRepo.revokeAllForUser(user.id);
            throw new RefreshTokenRevokedError();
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
            refreshToken: pair.token,
          };
        },
      );
    } catch (error) {
      if (isTenantSchemaOutdatedError(error)) {
        this.logger.warn(
          `Refresh rejected for outdated tenant schema (company ${command.companyId})`,
        );
        throw new InvalidRefreshTokenError();
      }

      throw error;
    }
  }
}
