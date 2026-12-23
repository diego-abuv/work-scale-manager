import type { UserRole } from '../../../shared/auth/user-role.js';

export interface AuthTokenPayload {
  userId: string;
  companyId: string;
  email: string;
  role: UserRole;
}

export const TOKEN_ISSUER = Symbol('TOKEN_ISSUER');

export interface ITokenIssuer {
  sign(payload: AuthTokenPayload): Promise<string>;
}
