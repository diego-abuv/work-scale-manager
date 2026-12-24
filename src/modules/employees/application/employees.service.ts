import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Employee } from '../domain/employee.entity.js';
import {
  EmployeeDepartmentInactiveError,
  EmployeeDepartmentNotFoundError,
  EmployeeDocumentTakenError,
  EmployeeEmailTakenError,
  EmployeeNotFoundError,
} from '../domain/errors/employee.errors.js';
import {
  EMPLOYEE_DEPARTMENT_LOOKUP,
  EMPLOYEE_REPOSITORY,
  type IEmployeeDepartmentLookup,
  type IEmployeeRepository,
} from '../domain/employee.repository.port.js';
import { toEmployeeOutput, type EmployeeOutput } from './employee.output.js';
import { paginate, type PaginatedOutput } from '../../../shared/pagination.js';
export interface CreateEmployeeCommand {
  name: string;
  email: string;
  document: string;
  hireDate: Date;
  departmentId: string;
}
export interface UpdateEmployeeCommand {
  id: string;
  name?: string;
  email?: string;
  document?: string;
  hireDate?: Date;
  departmentId?: string;
}
export interface ListEmployeesQuery {
  page?: number;
  limit?: number;
  search?: string;
  departmentId?: string;
  isActive?: boolean;
}
@Injectable()
export class EmployeesService {
  constructor(
    @Inject(EMPLOYEE_REPOSITORY) private readonly repo: IEmployeeRepository,
    @Inject(EMPLOYEE_DEPARTMENT_LOOKUP)
    private readonly departments: IEmployeeDepartmentLookup,
  ) {}
  async create(c: CreateEmployeeCommand): Promise<EmployeeOutput> {
    await this.assertDepartment(c.departmentId);
    const e = Employee.create({ id: randomUUID(), ...c });
    await this.assertUnique(e);
    return toEmployeeOutput(await this.repo.create(e));
  }
  async list(q: ListEmployeesQuery): Promise<PaginatedOutput<EmployeeOutput>> {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(100, Math.max(1, q.limit ?? 20));
    const r = await this.repo.list({
      page,
      limit,
      search: q.search?.trim() || undefined,
      departmentId: q.departmentId,
      isActive: q.isActive,
    });
    return paginate(r.items.map(toEmployeeOutput), r.total, page, limit);
  }
  async getById(id: string): Promise<EmployeeOutput> {
    return toEmployeeOutput(await this.mustFind(id));
  }
  async getMe(employeeId: string | null | undefined): Promise<EmployeeOutput> {
    if (!employeeId)
      throw new EmployeeNotFoundError(
        'No employee record is linked to this user',
      );
    return this.getById(employeeId);
  }
  async update(c: UpdateEmployeeCommand): Promise<EmployeeOutput> {
    const e = await this.mustFind(c.id);
    if (c.departmentId && c.departmentId !== e.departmentId)
      await this.assertDepartment(c.departmentId);
    e.update(c);
    await this.assertUnique(e);
    return toEmployeeOutput(await this.repo.update(e));
  }
  async deactivate(
    id: string,
    terminationDate?: Date,
  ): Promise<EmployeeOutput> {
    const e = await this.mustFind(id);
    e.deactivate(terminationDate);
    return toEmployeeOutput(await this.repo.update(e));
  }
  async reactivate(id: string): Promise<EmployeeOutput> {
    const e = await this.mustFind(id);
    e.reactivate();
    return toEmployeeOutput(await this.repo.update(e));
  }
  private async mustFind(id: string) {
    const e = await this.repo.findById(id);
    if (!e) throw new EmployeeNotFoundError();
    return e;
  }
  private async assertDepartment(id: string) {
    const d = await this.departments.findById(id);
    if (!d) throw new EmployeeDepartmentNotFoundError();
    if (!d.isActive) throw new EmployeeDepartmentInactiveError();
  }
  private async assertUnique(e: Employee) {
    const byEmail = await this.repo.findByEmail(e.email);
    if (byEmail && byEmail.id !== e.id) throw new EmployeeEmailTakenError();
    const byDoc = await this.repo.findByDocument(e.document);
    if (byDoc && byDoc.id !== e.id) throw new EmployeeDocumentTakenError();
  }
}
