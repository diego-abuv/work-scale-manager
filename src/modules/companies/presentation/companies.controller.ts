import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CreateCompanyUseCase } from '../application/use-cases/create-company.use-case.js';
import { DeleteCompanyUseCase } from '../application/use-cases/delete-company.use-case.js';
import { GetCompanyByIdUseCase } from '../application/use-cases/get-company-by-id.use-case.js';
import { GetCompanyBySlugUseCase } from '../application/use-cases/get-company-by-slug.use-case.js';
import { ListCompaniesUseCase } from '../application/use-cases/list-companies.use-case.js';
import { ProvisionCompanyUseCase } from '../application/use-cases/provision-company.use-case.js';
import { UpdateCompanyUseCase } from '../application/use-cases/update-company.use-case.js';
import { LogInterceptor } from '../../../shared/logger/logger.interceptor.js';
import { AdminApiKeyGuard } from '../../../shared/guards/admin-api-key.guard.js';
import { mapCompanyError } from './company-error.mapper.js';
import { CompanyResponseDto } from './dtos/company.response.dto.js';
import { CreateCompanyRequestDto } from './dtos/create-company.request.dto.js';
import { UpdateCompanyRequestDto } from './dtos/update-company.request.dto.js';
import { toCompanyResponse } from './mappers/company-response.mapper.js';

@ApiTags('Companies')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
@UseInterceptors(LogInterceptor)
@Controller('companies')
export class CompaniesController {
  constructor(
    private readonly createCompany: CreateCompanyUseCase,
    private readonly listCompanies: ListCompaniesUseCase,
    private readonly getCompanyById: GetCompanyByIdUseCase,
    private readonly getCompanyBySlug: GetCompanyBySlugUseCase,
    private readonly updateCompany: UpdateCompanyUseCase,
    private readonly deleteCompany: DeleteCompanyUseCase,
    private readonly provisionCompany: ProvisionCompanyUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a company and provision its tenant' })
  @ApiResponse({ status: 201, description: 'Company created and provisioned' })
  @ApiResponse({ status: 503, description: 'Provisioning failed' })
  async create(
    @Body() dto: CreateCompanyRequestDto,
  ): Promise<CompanyResponseDto> {
    try {
      const company = await this.createCompany.execute({
        name: dto.name,
        slug: dto.slug,
      });
      const provisioned = await this.provisionCompany.execute(company.id);
      return toCompanyResponse(provisioned);
    } catch (error) {
      mapCompanyError(error);
    }
  }

  @Post(':id/provision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reprovision a company tenant' })
  @ApiResponse({ status: 200, description: 'Company provisioned' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @ApiResponse({ status: 503, description: 'Provisioning failed' })
  async provision(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CompanyResponseDto> {
    try {
      const company = await this.provisionCompany.execute(id);
      return toCompanyResponse(company);
    } catch (error) {
      mapCompanyError(error);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List companies' })
  @ApiResponse({ status: 200, description: 'Company list' })
  async findAll(): Promise<CompanyResponseDto[]> {
    const companies = await this.listCompanies.execute();
    return companies.map(toCompanyResponse);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a company by slug' })
  @ApiResponse({ status: 200, description: 'Company' })
  async findBySlug(@Param('slug') slug: string): Promise<CompanyResponseDto> {
    const company = await this.getCompanyBySlug.execute(slug);
    if (!company) throw new NotFoundException();
    return toCompanyResponse(company);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a company by id' })
  @ApiResponse({ status: 200, description: 'Company' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CompanyResponseDto> {
    const company = await this.getCompanyById.execute(id);
    if (!company) throw new NotFoundException();
    return toCompanyResponse(company);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a company' })
  @ApiResponse({ status: 200, description: 'Updated' })
  @ApiResponse({ status: 400, description: 'Invalid payload' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyRequestDto,
  ): Promise<CompanyResponseDto> {
    try {
      const company = await this.updateCompany.execute({
        id,
        name: dto.name,
        slug: dto.slug,
      });
      return toCompanyResponse(company);
    } catch (error) {
      mapCompanyError(error);
    }
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a company' })
  @ApiResponse({ status: 200, description: 'Deleted' })
  @ApiResponse({ status: 400, description: 'Invalid id' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    try {
      await this.deleteCompany.execute(id);
    } catch (error) {
      mapCompanyError(error);
    }
  }
}
