import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerService } from '../../../shared/logger/logger.service.js';
import { TenantSchema } from '../../../shared/tenant/tenant-schema.js';
import { CompanyStatus } from '../domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../domain/company.repository.port.js';
import {
  TENANT_PROVISIONER,
  type ITenantProvisioner,
} from '../domain/tenant-provisioner.port.js';

@Injectable()
export class TenantReprovisionOnBootService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private bootTask: Promise<void> | null = null;
  private readonly bootCompletion: Promise<void>;
  private resolveBootCompletion!: () => void;

  constructor(
    @Inject(COMPANY_REPOSITORY)
    private readonly repo: ICompanyRepository,
    @Inject(TENANT_PROVISIONER)
    private readonly provisioner: ITenantProvisioner,
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
  ) {
    this.bootCompletion = new Promise<void>((resolve) => {
      this.resolveBootCompletion = resolve;
    });
  }

  onApplicationBootstrap(): void {
    this.bootTask = this.run().finally(() => {
      this.resolveBootCompletion();
    });
  }

  async whenComplete(): Promise<void> {
    await this.bootCompletion;
  }

  async onModuleDestroy(): Promise<void> {
    await this.bootTask;
  }

  private async run(): Promise<void> {
    if (this.configService.get<boolean>('AUTO_REPROVISION_ON_BOOT') === false) {
      this.logger.log(
        'Tenant auto-reprovision on boot is disabled',
        TenantReprovisionOnBootService.name,
      );
      return;
    }

    let companies;
    try {
      companies = await this.repo.findAll();
    } catch (error) {
      this.logger.error(
        `Tenant auto-reprovision could not list companies: ${errorMessage(error)}`,
        undefined,
        TenantReprovisionOnBootService.name,
      );
      return;
    }

    const active = companies.filter(
      (company) => company.status === CompanyStatus.ACTIVE,
    );

    for (const company of active) {
      try {
        await this.provisioner.provision(
          TenantSchema.fromCompanyId(company.id),
        );
        this.logger.log(
          `Tenant schema up to date for company ${company.id}`,
          TenantReprovisionOnBootService.name,
        );
      } catch (error) {
        this.logger.error(
          `Tenant auto-reprovision failed for company ${company.id}: ${errorMessage(error)}`,
          undefined,
          TenantReprovisionOnBootService.name,
        );
      }
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
