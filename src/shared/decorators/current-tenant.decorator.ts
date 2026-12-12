import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { TenantContext } from '../tenant/tenant.context.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';

type RequestWithUser = {
  user?: AuthenticatedUser;
};

export function resolveTenantId(request: unknown): string | undefined {
  if (typeof request === 'object' && request !== null && 'user' in request) {
    const companyId = (request as RequestWithUser).user?.companyId;

    if (typeof companyId === 'string' && companyId.length > 0) {
      return companyId;
    }
  }

  return TenantContext.store?.companyId;
}

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    return resolveTenantId(ctx.switchToHttp().getRequest());
  },
);
