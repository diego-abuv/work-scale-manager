import { Employee } from '../../domain/employee.entity.js';
export interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  document: string;
  hireDate: Date;
  departmentId: string;
  isActive: boolean;
  terminationDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export function toDomain(r: EmployeeRecord): Employee {
  return Employee.reconstitute(r);
}
export function toPersistence(e: Employee) {
  return {
    id: e.id,
    name: e.name,
    email: e.email,
    document: e.document,
    hireDate: e.hireDate,
    departmentId: e.departmentId,
    isActive: e.isActive,
    terminationDate: e.terminationDate,
  };
}
