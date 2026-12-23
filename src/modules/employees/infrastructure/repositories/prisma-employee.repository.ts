import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-tenant/index.js';
import { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import { Employee } from '../../domain/employee.entity.js';
import {
  EmployeeDepartmentNotFoundError,
  EmployeeDocumentTakenError,
  EmployeeEmailTakenError,
  EmployeeNotFoundError,
} from '../../domain/errors/employee.errors.js';
import type {
  IEmployeeDepartmentLookup,
  IEmployeeRepository,
  ListEmployeesFilter,
} from '../../domain/employee.repository.port.js';
import { toDomain, toPersistence } from '../mappers/employee.mapper.js';
export function translateEmployeePrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const t = JSON.stringify(error.meta ?? {});
      throw t.includes('document')
        ? new EmployeeDocumentTakenError()
        : new EmployeeEmailTakenError();
    }
    if (error.code === 'P2003') throw new EmployeeDepartmentNotFoundError();
    if (error.code === 'P2025') throw new EmployeeNotFoundError();
  }
  throw error;
}
@Injectable()
export class PrismaEmployeeRepository
  implements IEmployeeRepository, IEmployeeDepartmentLookup
{
  constructor(private readonly tenantPrisma: TenantPrismaService) {}
  async create(e: Employee) {
    try {
      return toDomain(
        await this.tenantPrisma.client.employee.create({
          data: toPersistence(e),
        }),
      );
    } catch (err) {
      translateEmployeePrismaError(err);
    }
  }
  async update(e: Employee) {
    try {
      const data = toPersistence(e);
      return toDomain(
        await this.tenantPrisma.client.employee.update({
          where: { id: e.id },
          data: {
            name: data.name,
            email: data.email,
            document: data.document,
            hireDate: data.hireDate,
            departmentId: data.departmentId,
            isActive: data.isActive,
            terminationDate: data.terminationDate,
          },
        }),
      );
    } catch (err) {
      translateEmployeePrismaError(err);
    }
  }
  async findById(id: string) {
    const r = await this.tenantPrisma.client.employee.findUnique({
      where: { id },
    });
    return r ? toDomain(r) : null;
  }
  async findByEmail(email: string) {
    const r = await this.tenantPrisma.client.employee.findUnique({
      where: { email },
    });
    return r ? toDomain(r) : null;
  }
  async findByDocument(document: string) {
    const r = await this.tenantPrisma.client.employee.findUnique({
      where: { document },
    });
    return r ? toDomain(r) : null;
  }
  async list(f: ListEmployeesFilter) {
    const where = {
      ...(f.search
        ? { name: { contains: f.search, mode: 'insensitive' as const } }
        : {}),
      ...(f.departmentId ? { departmentId: f.departmentId } : {}),
      ...(f.isActive !== undefined ? { isActive: f.isActive } : {}),
    };
    const [items, total] = await Promise.all([
      this.tenantPrisma.client.employee.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip: (f.page - 1) * f.limit,
        take: f.limit,
      }),
      this.tenantPrisma.client.employee.count({ where }),
    ]);
    return { items: items.map(toDomain), total };
  }
}
@Injectable()
export class PrismaEmployeeDepartmentLookup implements IEmployeeDepartmentLookup {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}
  async findById(id: string) {
    const r = await this.tenantPrisma.client.department.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });
    return r ?? null;
  }
}
