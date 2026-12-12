import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import type { IUserRepository } from '../../domain/user.repository.port.js';
import { User } from '../../domain/user.entity.js';
import { toDomain, toPersistence } from '../mappers/user.mapper.js';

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

  async create(user: User): Promise<User> {
    const created = await this.tenantPrisma.client.user.create({
      data: toPersistence(user),
    });

    return toDomain(created);
  }
}
