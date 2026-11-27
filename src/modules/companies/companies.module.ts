import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { CompanyService } from './application/company.service.js';
import { COMPANY_REPOSITORY } from './domain/company.repository.port.js';
import { PrismaCompanyRepository } from './infrastructure/repositories/prisma-company.repo.js';
import { CompaniesController } from './presentation/companies.controller.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';

@Module({
  imports: [PrismaModule],
  controllers: [CompaniesController],
  providers: [
    LogInterceptor,
    CompanyService,
    PrismaCompanyRepository,
    {
      provide: COMPANY_REPOSITORY,
      useExisting: PrismaCompanyRepository,
    },
  ],
  exports: [CompanyService],
})
export class CompaniesModule {}
