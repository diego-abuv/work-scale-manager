import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../shared/guards/roles.guard.js';
import { TenantInterceptor } from '../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';
import { BlockUserUseCase } from './application/use-cases/block-user.use-case.js';
import { ChangePasswordUseCase } from './application/use-cases/change-password.use-case.js';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case.js';
import { DeleteUserUseCase } from './application/use-cases/delete-user.use-case.js';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case.js';
import { LoginUseCase } from './application/use-cases/login.use-case.js';
import { LogoutUseCase } from './application/use-cases/logout.use-case.js';
import { RefreshTokenCleanupService } from './application/refresh-token-cleanup.service.js';
import { RefreshTokenUseCase } from './application/use-cases/refresh-token.use-case.js';
import { SeedAdminUseCase } from './application/use-cases/seed-admin.use-case.js';
import { UnblockUserUseCase } from './application/use-cases/unblock-user.use-case.js';
import { durationToMilliseconds } from './domain/duration.js';
import { PASSWORD_HASHER } from './domain/password-hasher.port.js';
import {
  REFRESH_TOKEN_GENERATOR,
  REFRESH_TOKEN_TTL_MS,
} from './domain/refresh-token-generator.port.js';
import { REFRESH_TOKEN_REPOSITORY } from './domain/refresh-token.repository.port.js';
import { TOKEN_ISSUER } from './domain/token-issuer.port.js';
import { USER_REPOSITORY } from './domain/user.repository.port.js';
import { PrismaRefreshTokenRepository } from './infrastructure/repositories/prisma-refresh-token.repository.js';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user.repository.js';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher.js';
import { CryptoRefreshTokenGenerator } from './infrastructure/security/crypto-refresh-token-generator.js';
import { JwtTokenIssuer } from './infrastructure/security/jwt-token-issuer.js';
import { JwtStrategy } from './infrastructure/strategies/jwt.strategy.js';
import { AuthController } from './presentation/auth.controller.js';

@Module({
  imports: [
    PrismaModule,
    CompaniesModule,
    PassportModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            name: 'login',
            limit: configService.getOrThrow<number>('AUTH_LOGIN_RATE_LIMIT'),
            ttl:
              configService.getOrThrow<number>('AUTH_RATE_LIMIT_TTL_SECONDS') *
              1000,
          },
          {
            name: 'refresh',
            limit: configService.getOrThrow<number>('AUTH_REFRESH_RATE_LIMIT'),
            ttl:
              configService.getOrThrow<number>('AUTH_RATE_LIMIT_TTL_SECONDS') *
              1000,
          },
        ],
      }),
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn:
            durationToMilliseconds(
              configService.getOrThrow<string>('JWT_EXPIRES_IN'),
            ) / 1000,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    JwtAuthGuard,
    RolesGuard,
    LogInterceptor,
    TenantInterceptor,
    JwtStrategy,
    LoginUseCase,
    CreateUserUseCase,
    ListUsersUseCase,
    BlockUserUseCase,
    UnblockUserUseCase,
    DeleteUserUseCase,
    ChangePasswordUseCase,
    RefreshTokenUseCase,
    LogoutUseCase,
    SeedAdminUseCase,
    RefreshTokenCleanupService,
    PrismaUserRepository,
    PrismaRefreshTokenRepository,
    BcryptPasswordHasher,
    CryptoRefreshTokenGenerator,
    JwtTokenIssuer,
    {
      provide: USER_REPOSITORY,
      useExisting: PrismaUserRepository,
    },
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      useExisting: PrismaRefreshTokenRepository,
    },
    {
      provide: PASSWORD_HASHER,
      useExisting: BcryptPasswordHasher,
    },
    {
      provide: TOKEN_ISSUER,
      useExisting: JwtTokenIssuer,
    },
    {
      provide: REFRESH_TOKEN_GENERATOR,
      useExisting: CryptoRefreshTokenGenerator,
    },
    {
      provide: REFRESH_TOKEN_TTL_MS,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        durationToMilliseconds(
          configService.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN'),
        ),
    },
  ],
})
export class AuthModule {}
