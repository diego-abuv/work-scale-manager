import type { UserRole } from './user-role.js';

export interface AuthenticatedUser {
  userId: string;
  companyId: string;
  email: string;
  role: UserRole;
  employeeId: string | null;
}
