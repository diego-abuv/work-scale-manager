import { Department } from '../domain/department.entity.js';
export interface DepartmentOutput {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export function toDepartmentOutput(d: Department): DepartmentOutput {
  return {
    id: d.id,
    name: d.name,
    isActive: d.isActive,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}
