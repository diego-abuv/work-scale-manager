import { Inject, Injectable } from '@nestjs/common';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { Company, CompanyStatus } from '../../domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../domain/company.repository.port.js';
import {
  CompanyNotFoundError,
  CompanyProvisioningFailedError,
} from '../../domain/errors/company.errors.js';
import {
  TENANT_PROVISIONER,
  type ITenantProvisioner,
} from '../../domain/tenant-provisioner.port.js';

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown provisioning error';
}

@Injectable()
export class ProvisionCompanyUseCase {
  constructor(
    @Inject(COMPANY_REPOSITORY)
    private readonly repo: ICompanyRepository,
    @Inject(TENANT_PROVISIONER)
    private readonly provisioner: ITenantProvisioner,
  ) {}

  async execute(companyId: string): Promise<Company> {
    const company = await this.repo.findById(companyId);

    if (!company) {
      throw new CompanyNotFoundError();
    }

    const wasActive = company.status === CompanyStatus.ACTIVE;

    try {
      const schema = TenantSchema.fromCompanyId(company.id);
      await this.provisioner.provision(schema);

      if (wasActive) {
        company.confirmActive();
      } else {
        company.markActive();
      }
    } catch (error) {
      company.markFailed(errorMessage(error));
      await this.repo.updateProvisioningState(company).catch(() => undefined);
      throw new CompanyProvisioningFailedError(company.id, error);
    }

    return this.repo.updateProvisioningState(company);
  }
}
