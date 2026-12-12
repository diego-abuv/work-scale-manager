import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { TenantInterceptor } from '../../shared/interceptors/tenant.interceptor.js';
import { LogInterceptor } from '../../shared/logger/logger.interceptor.js';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case.js';
import { LoginUseCase } from './application/use-cases/login.use-case.js';
import { PASSWORD_HASHER } from './domain/password-hasher.port.js';
import { TOKEN_ISSUER } from './domain/token-issuer.port.js';
import { USER_REPOSITORY } from './domain/user.repository.port.js';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user.repository.js';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher.js';
import { JwtTokenIssuer } from './infrastructure/security/jwt-token-issuer.js';
import { JwtStrategy } from './infrastructure/strategies/jwt.strategy.js';
import { AuthController } from './presentation/auth.controller.js';

@Module({
  imports: [
    PrismaModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.getOrThrow<string>(
            'JWT_EXPIRES_IN',
          ) as never,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    LogInterceptor,
    TenantInterceptor,
    JwtStrategy,
    LoginUseCase,
    CreateUserUseCase,
    PrismaUserRepository,
    BcryptPasswordHasher,
    JwtTokenIssuer,
    {
      provide: USER_REPOSITORY,
      useExisting: PrismaUserRepository,
    },
    {
      provide: PASSWORD_HASHER,
      useExisting: BcryptPasswordHasher,
    },
    {
      provide: TOKEN_ISSUER,
      useExisting: JwtTokenIssuer,
    },
  ],
})
export class AuthModule {}
