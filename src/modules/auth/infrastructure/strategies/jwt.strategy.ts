import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser } from '../../../../shared/auth/authenticated-user.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { TenantContext } from '../../../../shared/tenant/tenant.context.js';
import { isTenantSchemaOutdatedError } from '../../../../shared/tenant/tenant-schema-outdated.js';
import { USER_ROLES } from '../../../../shared/auth/user-role.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { USER_REPOSITORY } from '../../domain/user.repository.port.js';

interface JwtPayload {
  sub?: unknown;
  companyId?: unknown;
  email?: unknown;
  role?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    configService: ConfigService,
    @Inject(USER_REPOSITORY) private readonly repo: IUserRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (
      !TenantSchema.isValidUuid(payload.sub) ||
      typeof payload.companyId !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.role !== 'string' ||
      !(USER_ROLES as readonly string[]).includes(payload.role)
    ) {
      throw new UnauthorizedException();
    }

    TenantSchema.fromCompanyId(payload.companyId);

    const user = await TenantContext.run(
      { companyId: payload.companyId },
      async () => {
        try {
          return await this.repo.findById(payload.sub as string);
        } catch (error) {
          if (isTenantSchemaOutdatedError(error)) {
            this.logger.warn(
              `Access token rejected for outdated tenant schema (company ${String(payload.companyId)})`,
            );
            return null;
          }

          throw error;
        }
      },
    );

    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }

    return {
      userId: user.id,
      companyId: payload.companyId,
      email: user.email,
      role: user.role,
    };
  }
}
