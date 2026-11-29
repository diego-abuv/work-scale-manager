import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateCompanyUseCase } from '../application/use-cases/create-company.use-case.js';
import { DeleteCompanyUseCase } from '../application/use-cases/delete-company.use-case.js';
import { GetCompanyByIdUseCase } from '../application/use-cases/get-company-by-id.use-case.js';
import { GetCompanyBySlugUseCase } from '../application/use-cases/get-company-by-slug.use-case.js';
import { ListCompaniesUseCase } from '../application/use-cases/list-companies.use-case.js';
import { UpdateCompanyUseCase } from '../application/use-cases/update-company.use-case.js';
import { LogInterceptor } from '../../../shared/logger/logger.interceptor.js';
import { mapCompanyError } from './company-error.mapper.js';
import { CompanyResponseDto } from './dtos/company.response.dto.js';
import { CreateCompanyRequestDto } from './dtos/create-company.request.dto.js';
import { UpdateCompanyRequestDto } from './dtos/update-company.request.dto.js';
import { toCompanyResponse } from './mappers/company-response.mapper.js';

@ApiTags('Companies')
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
  ) {}

  @Post()
  @ApiOperation({ summary: 'Criar empresa' })
  @ApiResponse({ status: 201, description: 'Empresa criada' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async create(
    @Body() dto: CreateCompanyRequestDto,
  ): Promise<CompanyResponseDto> {
    try {
      const company = await this.createCompany.execute({
        name: dto.name,
        slug: dto.slug,
      });
      return toCompanyResponse(company);
    } catch (error) {
      mapCompanyError(error);
    }
  }

  @Get()
  @ApiOperation({ summary: 'Listar empresas' })
  @ApiResponse({ status: 200, description: 'Lista' })
  async findAll(): Promise<CompanyResponseDto[]> {
    const companies = await this.listCompanies.execute();
    return companies.map(toCompanyResponse);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Buscar empresa por slug' })
  @ApiResponse({ status: 200, description: 'Empresa' })
  async findBySlug(@Param('slug') slug: string): Promise<CompanyResponseDto> {
    const company = await this.getCompanyBySlug.execute(slug);
    if (!company) throw new NotFoundException();
    return toCompanyResponse(company);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar empresa por id' })
  @ApiResponse({ status: 200, description: 'Empresa' })
  @ApiResponse({ status: 404, description: 'Nao encontrada' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CompanyResponseDto> {
    const company = await this.getCompanyById.execute(id);
    if (!company) throw new NotFoundException();
    return toCompanyResponse(company);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar empresa' })
  @ApiResponse({ status: 200, description: 'Atualizada' })
  @ApiResponse({ status: 400, description: 'Payload invalido' })
  @ApiResponse({ status: 404, description: 'Nao encontrada' })
  @UsePipes(new ValidationPipe({ transform: true }))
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
  @ApiOperation({ summary: 'Excluir empresa' })
  @ApiResponse({ status: 200, description: 'Excluida' })
  @ApiResponse({ status: 400, description: 'Id invalido' })
  @ApiResponse({ status: 404, description: 'Nao encontrada' })
  async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    try {
      await this.deleteCompany.execute(id);
    } catch (error) {
      mapCompanyError(error);
    }
  }
}
