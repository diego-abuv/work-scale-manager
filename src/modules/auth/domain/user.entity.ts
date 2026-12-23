import {
  UserInvalidEmailError,
  UserInvalidPasswordHashError,
  UserEmployeeRequiredError,
  UserInvalidRoleError,
} from './errors/auth.errors.js';
import { USER_ROLES, type UserRole } from '../../../shared/auth/user-role.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

export interface CreateUserProps {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  employeeId?: string | null;
  isActive?: boolean;
}

export interface ReconstituteUserProps extends CreateUserProps {
  createdAt: Date;
  updatedAt: Date;
}

function normalizeEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';

  if (
    email.length === 0 ||
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(email)
  ) {
    throw new UserInvalidEmailError();
  }

  return email;
}

function normalizeRole(value: unknown): UserRole {
  if (
    typeof value !== 'string' ||
    !(USER_ROLES as readonly string[]).includes(value)
  ) {
    throw new UserInvalidRoleError();
  }

  return value as UserRole;
}

function normalizePasswordHash(value: unknown): string {
  const hash = typeof value === 'string' ? value.trim() : '';

  if (hash.length === 0) {
    throw new UserInvalidPasswordHashError();
  }

  return hash;
}

export class User {
  readonly id: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly employeeId: string | null;
  private _email: string;
  private _passwordHash: string;
  private _role: UserRole;
  private _isActive: boolean;

  private constructor(props: ReconstituteUserProps) {
    this.id = props.id;
    this._email = props.email;
    this._passwordHash = props.passwordHash;
    this._role = props.role;
    this._isActive = props.isActive ?? true;
    this.employeeId = props.employeeId ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  static create(props: CreateUserProps): User {
    if (props.role === 'EMPLOYEE' && !props.employeeId) {
      throw new UserEmployeeRequiredError();
    }
    const now = new Date();

    return new User({
      id: props.id,
      email: normalizeEmail(props.email),
      passwordHash: normalizePasswordHash(props.passwordHash),
      role: normalizeRole(props.role),
      employeeId: props.employeeId ?? null,
      isActive: props.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(props: ReconstituteUserProps): User {
    return new User({
      id: props.id,
      email: normalizeEmail(props.email),
      passwordHash: normalizePasswordHash(props.passwordHash),
      role: normalizeRole(props.role),
      employeeId: props.employeeId ?? null,
      isActive: props.isActive ?? true,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }

  get email(): string {
    return this._email;
  }

  get passwordHash(): string {
    return this._passwordHash;
  }

  get role(): UserRole {
    return this._role;
  }

  get isActive(): boolean {
    return this._isActive;
  }

  block(): void {
    this._isActive = false;
  }

  unblock(): void {
    this._isActive = true;
  }

  changePasswordHash(passwordHash: string): void {
    this._passwordHash = normalizePasswordHash(passwordHash);
  }
}
