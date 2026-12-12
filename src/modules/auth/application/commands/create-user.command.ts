import type { UserRole } from '../../domain/user.entity.js';

export interface CreateUserCommand {
  companyId: string;
  email: string;
  password: string;
  role: UserRole;
  employeeId?: string | null;
}
