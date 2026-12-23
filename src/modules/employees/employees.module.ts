import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';
import { EmployeesService } from './application/employees.service.js';
import {
  EMPLOYEE_DEPARTMENT_LOOKUP,
  EMPLOYEE_REPOSITORY,
} from './domain/employee.repository.port.js';
import {
  PrismaEmployeeDepartmentLookup,
  PrismaEmployeeRepository,
} from './infrastructure/repositories/prisma-employee.repository.js';
import { EmployeesController } from './presentation/employees.controller.js';
@Module({
  imports: [PrismaModule],
  controllers: [EmployeesController],
  providers: [
    JwtAuthGuard,
    RolesGuard,
    TenantInterceptor,
    LogInterceptor,
    EmployeesService,
    PrismaEmployeeRepository,
    PrismaEmployeeDepartmentLookup,
    { provide: EMPLOYEE_REPOSITORY, useExisting: PrismaEmployeeRepository },
    {
      provide: EMPLOYEE_DEPARTMENT_LOOKUP,
      useExisting: PrismaEmployeeDepartmentLookup,
    },
  ],
})
export class EmployeesModule {}
