import { Department } from '../../domain/department.entity.js';
export interface DepartmentRecord {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export function toDomain(r: DepartmentRecord): Department {
  return Department.reconstitute(r);
}
export function toPersistence(d: Department) {
  return { id: d.id, name: d.name, isActive: d.isActive };
}
