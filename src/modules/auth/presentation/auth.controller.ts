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
  @ApiOperation({ summary: 'Log in to the company tenant' })
  @ApiResponse({ status: 200, description: 'JWT token issued' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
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
  @ApiOperation({ summary: 'Renew tokens with the refresh token' })
  @ApiResponse({ status: 200, description: 'New tokens issued' })
  @ApiResponse({ status: 401, description: 'Invalid refresh token' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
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
  @ApiOperation({ summary: 'Revoke the refresh token' })
  @ApiResponse({ status: 204, description: 'Refresh token revoked' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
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
  @ApiOperation({ summary: 'Create a user in the tenant (ADMIN)' })
  @ApiResponse({ status: 201, description: 'User created' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permission' })
  @ApiResponse({
    status: 409,
    description: 'Email already in use in the tenant',
  })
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
  @ApiOperation({ summary: 'List users in the tenant (ADMIN/HR)' })
  @ApiResponse({ status: 200, description: 'Tenant users' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permission' })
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
  @ApiOperation({ summary: 'Block a user in the tenant (ADMIN)' })
  @ApiResponse({ status: 200, description: 'User blocked' })
  @ApiResponse({ status: 400, description: 'Cannot block yourself' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permission' })
  @ApiResponse({ status: 404, description: 'User not found' })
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
  @ApiOperation({ summary: 'Unblock a user in the tenant (ADMIN)' })
  @ApiResponse({ status: 200, description: 'User unblocked' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permission' })
  @ApiResponse({ status: 404, description: 'User not found' })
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
  @ApiOperation({ summary: 'Delete a user in the tenant (ADMIN)' })
  @ApiResponse({ status: 204, description: 'User deleted' })
  @ApiResponse({ status: 400, description: 'Cannot delete yourself' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permission' })
  @ApiResponse({ status: 404, description: 'User not found' })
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
  @ApiOperation({ summary: 'Change your own password' })
  @ApiResponse({ status: 204, description: 'Password changed' })
  @ApiResponse({ status: 400, description: 'Invalid new password' })
  @ApiResponse({ status: 401, description: 'Invalid current password' })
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
  @ApiOperation({ summary: 'Authenticated user and current tenant' })
  @ApiResponse({ status: 200, description: 'Authenticated user' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  me(@CurrentUser() user: AuthenticatedUser | undefined): AuthMeResponseDto {
    if (!user) {
      throw new UnauthorizedException();
    }

    return toAuthMeResponse(user);
  }
}
