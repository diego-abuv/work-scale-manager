import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import { Department } from '../../domain/department.entity.js';
import {
  DepartmentNameTakenError,
  DepartmentNotFoundError,
} from '../../domain/errors/department.errors.js';
import type {
  IDepartmentRepository,
  ListDepartmentsFilter,
} from '../../domain/department.repository.port.js';
import { toDomain, toPersistence } from '../mappers/department.mapper.js';
export function translateDepartmentPrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw new DepartmentNameTakenError();
    if (error.code === 'P2025') throw new DepartmentNotFoundError();
  }
  throw error;
}
@Injectable()
export class PrismaDepartmentRepository implements IDepartmentRepository {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}
  async create(d: Department) {
    try {
      return toDomain(
        await this.tenantPrisma.client.department.create({
          data: toPersistence(d),
        }),
      );
    } catch (e) {
      translateDepartmentPrismaError(e);
    }
  }
  async update(d: Department) {
    try {
      return toDomain(
        await this.tenantPrisma.client.department.update({
          where: { id: d.id },
          data: { name: d.name, isActive: d.isActive },
        }),
      );
    } catch (e) {
      translateDepartmentPrismaError(e);
    }
  }
  async findById(id: string) {
    const r = await this.tenantPrisma.client.department.findUnique({
      where: { id },
    });
    return r ? toDomain(r) : null;
  }
  async findByName(name: string) {
    const r = await this.tenantPrisma.client.department.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    return r ? toDomain(r) : null;
  }
  async list(f: ListDepartmentsFilter) {
    const where = {
      ...(f.search
        ? { name: { contains: f.search, mode: 'insensitive' as const } }
        : {}),
      ...(f.isActive !== undefined ? { isActive: f.isActive } : {}),
    };
    const [items, total] = await Promise.all([
      this.tenantPrisma.client.department.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip: (f.page - 1) * f.limit,
        take: f.limit,
      }),
      this.tenantPrisma.client.department.count({ where }),
    ]);
    return { items: items.map(toDomain), total };
  }
}
