import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerService } from '../../../shared/logger/logger.service.js';
import { TenantContext } from '../../../shared/tenant/tenant.context.js';
import { CompanyStatus } from '../../companies/domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../companies/domain/company.repository.port.js';
import { TenantReprovisionOnBootService } from '../../companies/application/tenant-reprovision-on-boot.service.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type IRefreshTokenRepository,
} from '../domain/refresh-token.repository.port.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class RefreshTokenCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private destroyed = false;

  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshRepo: IRefreshTokenRepository,
    @Inject(COMPANY_REPOSITORY)
    private readonly companyRepo: ICompanyRepository,
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
    private readonly reprovisionOnBoot: TenantReprovisionOnBootService,
  ) {}

  onApplicationBootstrap(): void {
    const intervalHours =
      this.configService.get<number>('REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS') ??
      24;

    if (intervalHours <= 0) {
      this.logger.log(
        'Refresh token cleanup is disabled',
        RefreshTokenCleanupService.name,
      );
      return;
    }

    void this.startAfterReprovision(intervalHours);
  }

  private async startAfterReprovision(intervalHours: number): Promise<void> {
    await this.reprovisionOnBoot.whenComplete();

    if (this.destroyed) {
      return;
    }

    void this.runOnce();
    this.timer = setInterval(() => {
      void this.runOnce();
    }, intervalHours * HOUR_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    this.destroyed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runOnce(now = new Date()): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;

    try {
      const retentionDays =
        this.configService.get<number>('REFRESH_TOKEN_RETENTION_DAYS') ?? 30;
      const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
      const companies = await this.companyRepo.findAll();
      const active = companies.filter(
        (company) => company.status === CompanyStatus.ACTIVE,
      );

      for (const company of active) {
        try {
          const deleted = await TenantContext.run(
            { companyId: company.id },
            () => this.refreshRepo.deleteStale(cutoff),
          );
          if (deleted > 0) {
            this.logger.log(
              `Deleted ${deleted} stale refresh tokens for company ${company.id}`,
              RefreshTokenCleanupService.name,
            );
          }
        } catch (error) {
          this.logger.error(
            `Refresh token cleanup failed for company ${company.id}: ${errorMessage(error)}`,
            undefined,
            RefreshTokenCleanupService.name,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Refresh token cleanup could not list companies: ${errorMessage(error)}`,
        undefined,
        RefreshTokenCleanupService.name,
      );
    } finally {
      this.running = false;
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
