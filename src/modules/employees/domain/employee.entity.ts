import { normalizeCpf } from './cpf.js';
import { EmployeeInvalidError } from './errors/employee.errors.js';
export interface EmployeeProps {
  id: string;
  name: string;
  email: string;
  document: string;
  hireDate: Date;
  departmentId: string;
  isActive?: boolean;
  terminationDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function name(v: unknown) {
  const n = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!n || n.length > 160)
    throw new EmployeeInvalidError('Employee name must not be empty');
  return n;
}
function email(v: unknown) {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!EMAIL.test(e) || e.length > 254)
    throw new EmployeeInvalidError(
      'Employee email must be a valid email address',
    );
  return e;
}
function doc(v: unknown) {
  const d = normalizeCpf(v);
  if (!d)
    throw new EmployeeInvalidError('Employee document must be a valid CPF');
  return d;
}
function date(v: Date, label: string) {
  if (!(v instanceof Date) || Number.isNaN(v.getTime()))
    throw new EmployeeInvalidError(`${label} must be a valid date`);
  return v;
}
export class Employee {
  readonly id: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  private _name: string;
  private _email: string;
  private _document: string;
  private _hireDate: Date;
  private _departmentId: string;
  private _isActive: boolean;
  private _terminationDate: Date | null;
  private constructor(p: EmployeeProps) {
    this.id = p.id;
    this._name = p.name;
    this._email = p.email;
    this._document = p.document;
    this._hireDate = p.hireDate;
    this._departmentId = p.departmentId;
    this._isActive = p.isActive ?? true;
    this._terminationDate = p.terminationDate ?? null;
    this.createdAt = p.createdAt;
    this.updatedAt = p.updatedAt;
  }
  static create(
    p: Omit<
      EmployeeProps,
      'createdAt' | 'updatedAt' | 'isActive' | 'terminationDate'
    >,
  ) {
    const now = new Date();
    return new Employee({
      id: p.id,
      name: name(p.name),
      email: email(p.email),
      document: doc(p.document),
      hireDate: date(p.hireDate, 'Hire date'),
      departmentId: p.departmentId,
      isActive: true,
      terminationDate: null,
      createdAt: now,
      updatedAt: now,
    });
  }
  static reconstitute(p: EmployeeProps) {
    return new Employee({
      ...p,
      name: name(p.name),
      email: email(p.email),
      document: doc(p.document),
      hireDate: date(p.hireDate, 'Hire date'),
    });
  }
  get name() {
    return this._name;
  }
  get email() {
    return this._email;
  }
  get document() {
    return this._document;
  }
  get hireDate() {
    return this._hireDate;
  }
  get departmentId() {
    return this._departmentId;
  }
  get isActive() {
    return this._isActive;
  }
  get terminationDate() {
    return this._terminationDate;
  }
  update(p: {
    name?: string;
    email?: string;
    document?: string;
    hireDate?: Date;
    departmentId?: string;
  }) {
    if (p.name !== undefined) this._name = name(p.name);
    if (p.email !== undefined) this._email = email(p.email);
    if (p.document !== undefined) this._document = doc(p.document);
    if (p.hireDate !== undefined)
      this._hireDate = date(p.hireDate, 'Hire date');
    if (p.departmentId !== undefined) this._departmentId = p.departmentId;
  }
  deactivate(terminationDate?: Date | null) {
    this._isActive = false;
    this._terminationDate = terminationDate
      ? date(terminationDate, 'Termination date')
      : new Date();
  }
  reactivate() {
    this._isActive = true;
    this._terminationDate = null;
  }
}
