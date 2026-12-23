import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';
import { DepartmentsService } from './application/departments.service.js';
import { DEPARTMENT_REPOSITORY } from './domain/department.repository.port.js';
import { PrismaDepartmentRepository } from './infrastructure/repositories/prisma-department.repository.js';
import { DepartmentsController } from './presentation/departments.controller.js';
@Module({
  imports: [PrismaModule],
  controllers: [DepartmentsController],
  providers: [
    JwtAuthGuard,
    RolesGuard,
    TenantInterceptor,
    LogInterceptor,
    DepartmentsService,
    PrismaDepartmentRepository,
    { provide: DEPARTMENT_REPOSITORY, useExisting: PrismaDepartmentRepository },
  ],
})
export class DepartmentsModule {}
