import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { CreateCompanyUseCase } from './application/use-cases/create-company.use-case.js';
import { DeleteCompanyUseCase } from './application/use-cases/delete-company.use-case.js';
import { GetCompanyByIdUseCase } from './application/use-cases/get-company-by-id.use-case.js';
import { GetCompanyBySlugUseCase } from './application/use-cases/get-company-by-slug.use-case.js';
import { ListCompaniesUseCase } from './application/use-cases/list-companies.use-case.js';
import { ProvisionCompanyUseCase } from './application/use-cases/provision-company.use-case.js';
import { TenantReprovisionOnBootService } from './application/tenant-reprovision-on-boot.service.js';
import { UpdateCompanyUseCase } from './application/use-cases/update-company.use-case.js';
import { COMPANY_REPOSITORY } from './domain/company.repository.port.js';
import { TENANT_PROVISIONER } from './domain/tenant-provisioner.port.js';
import { PrismaCompanyRepository } from './infrastructure/repositories/prisma-company.repo.js';
import { PgTenantProvisioner } from './infrastructure/provisioning/pg-tenant-provisioner.js';
import { CompaniesController } from './presentation/companies.controller.js';
import { AdminApiKeyGuard } from '../../shared/guards/admin-api-key.guard.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';

@Module({
  imports: [PrismaModule],
  controllers: [CompaniesController],
  providers: [
    LogInterceptor,
    AdminApiKeyGuard,
    CreateCompanyUseCase,
    ListCompaniesUseCase,
    GetCompanyByIdUseCase,
    GetCompanyBySlugUseCase,
    UpdateCompanyUseCase,
    DeleteCompanyUseCase,
    ProvisionCompanyUseCase,
    TenantReprovisionOnBootService,
    PrismaCompanyRepository,
    PgTenantProvisioner,
    {
      provide: COMPANY_REPOSITORY,
      useExisting: PrismaCompanyRepository,
    },
    {
      provide: TENANT_PROVISIONER,
      useExisting: PgTenantProvisioner,
    },
  ],
  exports: [COMPANY_REPOSITORY, TenantReprovisionOnBootService],
})
export class CompaniesModule {}
