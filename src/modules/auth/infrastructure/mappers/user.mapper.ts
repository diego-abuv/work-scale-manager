import type { User as PrismaUser } from '../../../../generated/prisma-tenant/index.js';
import { User } from '../../domain/user.entity.js';
import type { UserRole } from '../../../../shared/auth/user-role.js';

export function toDomain(record: PrismaUser): User {
  return User.reconstitute({
    id: record.id,
    email: record.email,
    passwordHash: record.passwordHash,
    role: record.role,
    employeeId: record.employeeId,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

export function toPersistence(user: User): {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  employeeId: string | null;
  isActive: boolean;
} {
  return {
    id: user.id,
    email: user.email,
    passwordHash: user.passwordHash,
    role: user.role,
    employeeId: user.employeeId,
    isActive: user.isActive,
  };
}
