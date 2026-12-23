import { DepartmentInvalidNameError } from './errors/department.errors.js';
export interface DepartmentProps {
  id: string;
  name: string;
  isActive?: boolean;
  createdAt: Date;
  updatedAt: Date;
}
function normalizeName(v: unknown): string {
  const n = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!n || n.length > 120) throw new DepartmentInvalidNameError();
  return n;
}
export class Department {
  readonly id: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  private _name: string;
  private _isActive: boolean;
  private constructor(p: DepartmentProps) {
    this.id = p.id;
    this._name = p.name;
    this._isActive = p.isActive ?? true;
    this.createdAt = p.createdAt;
    this.updatedAt = p.updatedAt;
  }
  static create(p: { id: string; name: string }): Department {
    const now = new Date();
    return new Department({
      id: p.id,
      name: normalizeName(p.name),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  static reconstitute(p: DepartmentProps): Department {
    return new Department({ ...p, name: normalizeName(p.name) });
  }
  get name() {
    return this._name;
  }
  get isActive() {
    return this._isActive;
  }
  rename(name: string) {
    this._name = normalizeName(name);
  }
  deactivate() {
    this._isActive = false;
  }
  reactivate() {
    this._isActive = true;
  }
}
