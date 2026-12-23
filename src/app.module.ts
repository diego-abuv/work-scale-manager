import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { HealthModule } from './infra/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CompaniesModule } from './modules/companies/companies.module.js';
import { DepartmentsModule } from './modules/departments/departments.module.js';
import { EmployeesModule } from './modules/employees/employees.module.js';
import { LoggerModule } from './shared/logger/logger.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    LoggerModule,
    PrismaModule,
    HealthModule,
    CompaniesModule,
    AuthModule,
    DepartmentsModule,
    EmployeesModule,
  ],
})
export class AppModule {}
