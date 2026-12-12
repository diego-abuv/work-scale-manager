import type { UserRole } from '../../modules/auth/domain/user.entity.js';

export interface AuthenticatedUser {
  userId: string;
  companyId: string;
  email: string;
  role: UserRole;
}
