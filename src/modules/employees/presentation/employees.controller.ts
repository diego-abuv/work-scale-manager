import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../shared/auth/authenticated-user.js';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator.js';
import { Roles } from '../../../shared/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../../shared/logger/logger.interceptor.js';
import { EmployeesService } from '../application/employees.service.js';
import { mapEmployeeError } from './employee-error.mapper.js';
import {
  CreateEmployeeDto,
  DeactivateEmployeeDto,
  ListEmployeesQueryDto,
  UpdateEmployeeDto,
} from './dtos/employee.dto.js';
function parseDate(v?: string): Date | undefined {
  return v ? new Date(`${v.slice(0, 10)}T00:00:00.000Z`) : undefined;
}
@ApiTags('Employees')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LogInterceptor, TenantInterceptor)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}
  @Post()
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Create an employee record (ADMIN/HR)' })
  @ApiResponse({ status: 201, description: 'Employee created' })
  @ApiResponse({ status: 400, description: 'Invalid CPF or department' })
  @ApiResponse({ status: 409, description: 'Email or document already in use' })
  async create(@Body() dto: CreateEmployeeDto) {
    try {
      return await this.service.create({
        ...dto,
        hireDate: parseDate(dto.hireDate)!,
      });
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Get()
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'List employees (ADMIN/HR)' })
  async list(@Query() q: ListEmployeesQueryDto) {
    try {
      return await this.service.list(q);
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Get('me')
  @Roles('ADMIN', 'HR', 'EMPLOYEE')
  @ApiOperation({ summary: 'Own employee record' })
  @ApiResponse({
    status: 404,
    description: 'No employee record linked to this user',
  })
  async me(@CurrentUser() user: AuthenticatedUser | undefined) {
    if (!user) throw new UnauthorizedException();
    try {
      return await this.service.getMe(user.employeeId);
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Get(':id')
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Get an employee (ADMIN/HR)' })
  async get(@Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.service.getById(id);
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Patch(':id')
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Update an employee (ADMIN/HR)' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    try {
      return await this.service.update({
        id,
        ...dto,
        hireDate: parseDate(dto.hireDate),
      });
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Patch(':id/deactivate')
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Deactivate an employee (ADMIN/HR)' })
  async deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeactivateEmployeeDto,
  ) {
    try {
      return await this.service.deactivate(id, parseDate(dto?.terminationDate));
    } catch (e) {
      mapEmployeeError(e);
    }
  }
  @Patch(':id/reactivate')
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Reactivate an employee (ADMIN/HR)' })
  async reactivate(@Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.service.reactivate(id);
    } catch (e) {
      mapEmployeeError(e);
    }
  }
}
