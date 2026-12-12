import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenantContext } from '../tenant/tenant.context.js';
import { TenantSchema } from '../tenant/tenant-schema.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
    }>();
    const companyId = request.user?.companyId;

    if (typeof companyId !== 'string' || companyId.length === 0) {
      throw new UnauthorizedException('Tenant not resolved');
    }

    try {
      TenantSchema.fromCompanyId(companyId);
    } catch {
      throw new UnauthorizedException('Tenant not resolved');
    }

    return new Observable((subscriber) => {
      TenantContext.run({ companyId }, () => {
        next.handle().subscribe(subscriber);
      });
    });
  }
}
