import { Inject, Injectable } from '@nestjs/common';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import type { IRefreshTokenGenerator } from '../../domain/refresh-token-generator.port.js';
import { REFRESH_TOKEN_GENERATOR } from '../../domain/refresh-token-generator.port.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../domain/refresh-token.repository.port.js';
import type { LogoutCommand } from '../commands/logout.command.js';

@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
    @Inject(REFRESH_TOKEN_GENERATOR)
    private readonly generator: IRefreshTokenGenerator,
  ) {}

  async execute(command: LogoutCommand): Promise<void> {
    TenantSchema.fromCompanyId(command.companyId);

    await TenantContext.run({ companyId: command.companyId }, async () => {
      const tokenHash = this.generator.hash(command.refreshToken);
      const stored = await this.refreshRepo.findByTokenHash(tokenHash);

      if (!stored || stored.userId !== command.userId || stored.isRevoked()) {
        return;
      }

      stored.revoke();
      await this.refreshRepo.revoke(stored);
    });
  }
}
