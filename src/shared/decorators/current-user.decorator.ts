import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';

export function resolveAuthenticatedUser(
  request: unknown,
): AuthenticatedUser | undefined {
  if (typeof request === 'object' && request !== null && 'user' in request) {
    const user = (request as { user?: AuthenticatedUser }).user;

    if (user && typeof user.userId === 'string') {
      return user;
    }
  }

  return undefined;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    return resolveAuthenticatedUser(ctx.switchToHttp().getRequest());
  },
);
