import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import {
  UserEmailTakenError,
  UserEmployeeNotFoundError,
  UserNotFoundError,
} from '../../domain/errors/auth.errors.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { User } from '../../domain/user.entity.js';
import { toDomain, toPersistence } from '../mappers/user.mapper.js';

function isEmployeeForeignKeyError(
  error: Prisma.PrismaClientKnownRequestError,
): boolean {
  const meta = error.meta as
    { field_name?: unknown; constraint?: unknown } | undefined;
  const field = meta?.field_name ?? meta?.constraint;

  return typeof field === 'string' && field.includes('employeeId');
}

export function translateUserPrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw new UserEmailTakenError();
    if (error.code === 'P2003' && isEmployeeForeignKeyError(error)) {
      throw new UserEmployeeNotFoundError();
    }
    if (error.code === 'P2025') throw new UserNotFoundError();
  }

  throw error;
}

@Injectable()
export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    const record = await this.tenantPrisma.client.user.findUnique({
      where: { email },
    });

    return record ? toDomain(record) : null;
  }

  async findById(id: string): Promise<User | null> {
    const record = await this.tenantPrisma.client.user.findUnique({
      where: { id },
    });

    return record ? toDomain(record) : null;
  }

  async findAll(): Promise<User[]> {
    const records = await this.tenantPrisma.client.user.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return records.map(toDomain);
  }

  async update(user: User): Promise<User> {
    try {
      const updated = await this.tenantPrisma.client.user.update({
        where: { id: user.id },
        data: {
          email: user.email,
          passwordHash: user.passwordHash,
          role: user.role,
          employeeId: user.employeeId,
          isActive: user.isActive,
        },
      });

      return toDomain(updated);
    } catch (error) {
      translateUserPrismaError(error);
    }
  }

  async create(user: User): Promise<User> {
    try {
      const created = await this.tenantPrisma.client.user.create({
        data: toPersistence(user),
      });

      return toDomain(created);
    } catch (error) {
      translateUserPrismaError(error);
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.tenantPrisma.client.user.delete({ where: { id } });
    } catch (error) {
      translateUserPrismaError(error);
    }
  }
}
