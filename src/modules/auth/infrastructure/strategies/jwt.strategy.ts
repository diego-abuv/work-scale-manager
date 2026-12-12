import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser } from '../../../../shared/auth/authenticated-user.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { USER_ROLES } from '../../domain/user.entity.js';

interface JwtPayload {
  sub?: unknown;
  companyId?: unknown;
  email?: unknown;
  role?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: JwtPayload): AuthenticatedUser {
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

    return {
      userId: payload.sub,
      companyId: payload.companyId,
      email: payload.email,
      role: payload.role as (typeof USER_ROLES)[number],
    };
  }
}
