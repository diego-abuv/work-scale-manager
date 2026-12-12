import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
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
import { BlockUserUseCase } from '../application/use-cases/block-user.use-case.js';
import { ChangePasswordUseCase } from '../application/use-cases/change-password.use-case.js';
import { CreateUserUseCase } from '../application/use-cases/create-user.use-case.js';
import { DeleteUserUseCase } from '../application/use-cases/delete-user.use-case.js';
import { ListUsersUseCase } from '../application/use-cases/list-users.use-case.js';
import { LoginUseCase } from '../application/use-cases/login.use-case.js';
import { LogoutUseCase } from '../application/use-cases/logout.use-case.js';
import { RefreshTokenUseCase } from '../application/use-cases/refresh-token.use-case.js';
import { UnblockUserUseCase } from '../application/use-cases/unblock-user.use-case.js';
import { mapAuthError } from './auth-error.mapper.js';
import {
  AuthMeResponseDto,
  LoginResponseDto,
  UserResponseDto,
} from './dtos/auth.response.dto.js';
import { ChangePasswordRequestDto } from './dtos/change-password.request.dto.js';
import { CreateUserRequestDto } from './dtos/create-user.request.dto.js';
import { LoginRequestDto } from './dtos/login.request.dto.js';
import { LogoutRequestDto } from './dtos/logout.request.dto.js';
import { RefreshRequestDto } from './dtos/refresh.request.dto.js';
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
    private readonly listUsersUseCase: ListUsersUseCase,
    private readonly blockUserUseCase: BlockUserUseCase,
    private readonly unblockUserUseCase: UnblockUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
    private readonly changePasswordUseCase: ChangePasswordUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ refresh: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login no tenant da empresa' })
  @ApiResponse({ status: 200, description: 'Token JWT emitido' })
  @ApiResponse({ status: 401, description: 'Credenciais invalidas' })
  @ApiResponse({ status: 429, description: 'Muitas tentativas' })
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
        this.configService.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN'),
      );
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Post('refresh')
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ login: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar o token com o refresh token' })
  @ApiResponse({ status: 200, description: 'Novos tokens emitidos' })
  @ApiResponse({ status: 401, description: 'Refresh token invalido' })
  @ApiResponse({ status: 429, description: 'Muitas tentativas' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async refresh(@Body() dto: RefreshRequestDto): Promise<LoginResponseDto> {
    try {
      const result = await this.refreshTokenUseCase.execute({
        companyId: dto.companyId,
        refreshToken: dto.refreshToken,
      });

      return toLoginResponse(
        result,
        this.configService.getOrThrow<string>('JWT_EXPIRES_IN'),
        this.configService.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN'),
      );
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(TenantInterceptor)
  @ApiOperation({ summary: 'Revogar o refresh token' })
  @ApiResponse({ status: 204, description: 'Refresh token revogado' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async logout(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: LogoutRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedException();
    }

    try {
      await this.logoutUseCase.execute({
        companyId: user.companyId,
        userId: user.userId,
        refreshToken: dto.refreshToken,
      });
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

  @Get('users')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(TenantInterceptor)
  @Roles('ADMIN', 'HR')
  @ApiOperation({ summary: 'Listar usuarios do tenant (ADMIN/HR)' })
  @ApiResponse({ status: 200, description: 'Usuarios do tenant' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @ApiResponse({ status: 403, description: 'Sem permissao' })
  async listUsers(
    @CurrentTenant() companyId: string | undefined,
  ): Promise<UserResponseDto[]> {
    if (!companyId) {
      throw new UnauthorizedException('Tenant not resolved');
    }

    try {
      const users = await this.listUsersUseCase.execute({ companyId });

      return users.map(toUserResponse);
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Patch('users/:id/block')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(TenantInterceptor)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Bloquear usuario do tenant (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Usuario bloqueado' })
  @ApiResponse({ status: 400, description: 'Nao pode bloquear a si mesmo' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @ApiResponse({ status: 403, description: 'Sem permissao' })
  @ApiResponse({ status: 404, description: 'Usuario nao encontrado' })
  async blockUser(
    @CurrentUser() actor: AuthenticatedUser | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    if (!actor) {
      throw new UnauthorizedException();
    }

    try {
      const user = await this.blockUserUseCase.execute({
        companyId: actor.companyId,
        actorId: actor.userId,
        userId: id,
      });

      return toUserResponse(user);
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Patch('users/:id/unblock')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(TenantInterceptor)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Desbloquear usuario do tenant (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Usuario desbloqueado' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @ApiResponse({ status: 403, description: 'Sem permissao' })
  @ApiResponse({ status: 404, description: 'Usuario nao encontrado' })
  async unblockUser(
    @CurrentUser() actor: AuthenticatedUser | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    if (!actor) {
      throw new UnauthorizedException();
    }

    try {
      const user = await this.unblockUserUseCase.execute({
        companyId: actor.companyId,
        actorId: actor.userId,
        userId: id,
      });

      return toUserResponse(user);
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(TenantInterceptor)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Remover usuario do tenant (ADMIN)' })
  @ApiResponse({ status: 204, description: 'Usuario removido' })
  @ApiResponse({ status: 400, description: 'Nao pode remover a si mesmo' })
  @ApiResponse({ status: 401, description: 'Nao autenticado' })
  @ApiResponse({ status: 403, description: 'Sem permissao' })
  @ApiResponse({ status: 404, description: 'Usuario nao encontrado' })
  async deleteUser(
    @CurrentUser() actor: AuthenticatedUser | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    if (!actor) {
      throw new UnauthorizedException();
    }

    try {
      await this.deleteUserUseCase.execute({
        companyId: actor.companyId,
        actorId: actor.userId,
        userId: id,
      });
    } catch (error) {
      mapAuthError(error);
    }
  }

  @Patch('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(TenantInterceptor)
  @ApiOperation({ summary: 'Trocar a propria senha' })
  @ApiResponse({ status: 204, description: 'Senha alterada' })
  @ApiResponse({ status: 400, description: 'Nova senha invalida' })
  @ApiResponse({ status: 401, description: 'Senha atual invalida' })
  @UsePipes(new ValidationPipe({ transform: true }))
  async changePassword(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: ChangePasswordRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedException();
    }

    try {
      await this.changePasswordUseCase.execute({
        companyId: user.companyId,
        userId: user.userId,
        currentPassword: dto.currentPassword,
        newPassword: dto.newPassword,
      });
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
