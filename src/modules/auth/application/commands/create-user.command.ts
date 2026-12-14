import type { UserRole } from '../../../../shared/auth/user-role.js';

export interface CreateUserCommand {
  companyId: string;
  email: string;
  password: string;
  role: UserRole;
  employeeId?: string | null;
}
