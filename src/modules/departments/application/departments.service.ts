import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Department } from '../domain/department.entity.js';
import {
  DepartmentNameTakenError,
  DepartmentNotFoundError,
} from '../domain/errors/department.errors.js';
import {
  DEPARTMENT_REPOSITORY,
  type IDepartmentRepository,
} from '../domain/department.repository.port.js';
import { paginate, type PaginatedOutput } from '../../../shared/pagination.js';
import {
  toDepartmentOutput,
  type DepartmentOutput,
} from './department.output.js';
export interface CreateDepartmentCommand {
  name: string;
}
export interface UpdateDepartmentCommand {
  id: string;
  name: string;
}
export interface ListDepartmentsQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
}
@Injectable()
export class DepartmentsService {
  constructor(
    @Inject(DEPARTMENT_REPOSITORY) private readonly repo: IDepartmentRepository,
  ) {}
  async create(c: CreateDepartmentCommand): Promise<DepartmentOutput> {
    const d = Department.create({ id: randomUUID(), name: c.name });
    if (await this.repo.findByName(d.name))
      throw new DepartmentNameTakenError();
    return toDepartmentOutput(await this.repo.create(d));
  }
  async list(
    q: ListDepartmentsQuery,
  ): Promise<PaginatedOutput<DepartmentOutput>> {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(100, Math.max(1, q.limit ?? 20));
    const r = await this.repo.list({
      page,
      limit,
      search: q.search?.trim() || undefined,
      isActive: q.isActive,
    });
    return paginate(r.items.map(toDepartmentOutput), r.total, page, limit);
  }
  async getById(id: string): Promise<DepartmentOutput> {
    return toDepartmentOutput(await this.mustFind(id));
  }
  async update(c: UpdateDepartmentCommand): Promise<DepartmentOutput> {
    const d = await this.mustFind(c.id);
    d.rename(c.name);
    const existing = await this.repo.findByName(d.name);
    if (existing && existing.id !== d.id) throw new DepartmentNameTakenError();
    return toDepartmentOutput(await this.repo.update(d));
  }
  async deactivate(id: string): Promise<DepartmentOutput> {
    const d = await this.mustFind(id);
    d.deactivate();
    return toDepartmentOutput(await this.repo.update(d));
  }
  async reactivate(id: string): Promise<DepartmentOutput> {
    const d = await this.mustFind(id);
    d.reactivate();
    return toDepartmentOutput(await this.repo.update(d));
  }
  private async mustFind(id: string): Promise<Department> {
    const d = await this.repo.findById(id);
    if (!d) throw new DepartmentNotFoundError();
    return d;
  }
}
