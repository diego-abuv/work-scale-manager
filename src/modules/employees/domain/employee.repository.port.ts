import { Employee } from './employee.entity.js';
export const EMPLOYEE_REPOSITORY = Symbol('EMPLOYEE_REPOSITORY');
export const EMPLOYEE_DEPARTMENT_LOOKUP = Symbol('EMPLOYEE_DEPARTMENT_LOOKUP');
export interface ListEmployeesFilter {
  page: number;
  limit: number;
  search?: string;
  departmentId?: string;
  isActive?: boolean;
}
export interface IEmployeeRepository {
  create(e: Employee): Promise<Employee>;
  update(e: Employee): Promise<Employee>;
  findById(id: string): Promise<Employee | null>;
  findByEmail(email: string): Promise<Employee | null>;
  findByDocument(document: string): Promise<Employee | null>;
  list(f: ListEmployeesFilter): Promise<{ items: Employee[]; total: number }>;
}
export interface IEmployeeDepartmentLookup {
  findById(id: string): Promise<{ id: string; isActive: boolean } | null>;
}
