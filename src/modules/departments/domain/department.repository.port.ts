import { Department } from './department.entity.js';
export const DEPARTMENT_REPOSITORY = Symbol('DEPARTMENT_REPOSITORY');
export interface ListDepartmentsFilter {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}
export interface IDepartmentRepository {
  create(d: Department): Promise<Department>;
  update(d: Department): Promise<Department>;
  findById(id: string): Promise<Department | null>;
  findByName(name: string): Promise<Department | null>;
  list(
    f: ListDepartmentsFilter,
  ): Promise<{ items: Department[]; total: number }>;
}
