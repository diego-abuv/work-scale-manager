import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../../shared/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../../shared/logger/logger.interceptor.js';
import { DepartmentsService } from '../application/departments.service.js';
import { mapDepartmentError } from './department-error.mapper.js';
import {
  CreateDepartmentDto,
  ListDepartmentsQueryDto,
  UpdateDepartmentDto,
} from './dtos/department.dto.js';
@ApiTags('Departments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LogInterceptor, TenantInterceptor)
@Roles('ADMIN', 'HR')
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly service: DepartmentsService) {}
  @Post()
  @ApiOperation({ summary: 'Create a department (ADMIN/HR)' })
  @ApiResponse({ status: 201, description: 'Department created' })
  @ApiResponse({ status: 409, description: 'Name already in use' })
  async create(@Body() dto: CreateDepartmentDto) {
    try {
      return await this.service.create(dto);
    } catch (e) {
      mapDepartmentError(e);
    }
  }
  @Get()
  @ApiOperation({ summary: 'List departments (ADMIN/HR)' })
  async list(@Query() q: ListDepartmentsQueryDto) {
    try {
      return await this.service.list(q);
    } catch (e) {
      mapDepartmentError(e);
    }
  }
  @Get(':id')
  @ApiOperation({ summary: 'Get a department (ADMIN/HR)' })
  async get(@Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.service.getById(id);
    } catch (e) {
      mapDepartmentError(e);
    }
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Rename a department (ADMIN/HR)' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    try {
      return await this.service.update({ id, name: dto.name });
    } catch (e) {
      mapDepartmentError(e);
    }
  }
  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'Deactivate a department (ADMIN/HR)' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.service.deactivate(id);
    } catch (e) {
      mapDepartmentError(e);
    }
  }
  @Patch(':id/reactivate')
  @ApiOperation({ summary: 'Reactivate a department (ADMIN/HR)' })
  async reactivate(@Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.service.reactivate(id);
    } catch (e) {
      mapDepartmentError(e);
    }
  }
}
