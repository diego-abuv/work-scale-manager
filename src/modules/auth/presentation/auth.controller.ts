import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../shared/auth/authenticated-user.js';
import { CurrentTenant } from '../../../shared/decorators/current-tenant.decorator.js';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator.js';
import { Roles } from '../../../shared/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../../shared/logger/logger.interceptor.js';
import { CreateUserUseCase } from '../application/use-cases/create-user.use-case.js';
import { LoginUseCase } from '../application/use-cases/login.use-case.js';
import { mapAuthError } from './auth-error.mapper.js';
import {
  AuthMeResponseDto,
  LoginResponseDto,
  UserResponseDto,
} from './dtos/auth.response.dto.js';
import { CreateUserRequestDto } from './dtos/create-user.request.dto.js';
import { LoginRequestDto } from './dtos/login.request.dto.js';
import {
  toAuthMeResponse,
  toLoginResponse,
  toUserResponse,
} from './mappers/auth-response.mapper.js';

@ApiTags('Auth')
@UseInterceptors(LogInterceptor)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly createUserUseCase: CreateUserUseCase,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login no tenant da empresa' })
  @ApiResponse({ status: 200, description: 'Token JWT emitido' })
  @ApiResponse({ status: 401, description: 'Credenciais invalidas' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async login(@Body() dto: LoginRequestDto): Promise<LoginResponseDto> {
    try {
      const result = await this.loginUseCase.execute({
        companyId: dto.companyId,
        email: dto.email,
        password: dto.password,
      });

      return toLoginResponse(
        result,
        this.configService.getOrThrow<string>('JWT_EXPIRES_IN'),
      );
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Post('users')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(TenantInterceptor)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Criar usuario no tenant (ADMIN)' })
  @ApiResponse({ status: 201, description: 'Usuario criado' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @ApiResponse({ status: 403, description: 'Sem permissao' })
  @ApiResponse({ status: 409, description: 'Email ja em uso no tenant' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async createUser(
    @CurrentTenant() companyId: string | undefined,
    @Body() dto: CreateUserRequestDto,
  ): Promise<UserResponseDto> {
    if (!companyId) {
      throw new UnauthorizedException('Tenant not resolved');
    }

    try {
      const user = await this.createUserUseCase.execute({
        companyId,
        email: dto.email,
        password: dto.password,
        role: dto.role,
        employeeId: dto.employeeId ?? null,
      });

      return toUserResponse(user);
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(TenantInterceptor)
  @ApiOperation({ summary: 'Usuario autenticado e tenant atual' })
  @ApiResponse({ status: 200, description: 'Usuario autenticado' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  me(@CurrentUser() user: AuthenticatedUser | undefined): AuthMeResponseDto {
    if (!user) {
      throw new UnauthorizedException();
    }

    return toAuthMeResponse(user);
  }
}
