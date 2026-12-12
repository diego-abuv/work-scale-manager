import {
  CompanyInvalidNameError,
  CompanyInvalidSlugError,
  CompanyNoChangesError,
} from './errors/company.errors.js';

const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 100;
const SLUG_MIN_LENGTH = 2;
const SLUG_MAX_LENGTH = 50;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UNKNOWN_PROVISIONING_ERROR = 'Unknown provisioning error';

export interface CreateCompanyProps {
  id: string;
  name: string;
  slug: string;
}

export enum CompanyStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  FAILED = 'FAILED',
}

export interface ReconstituteCompanyProps extends CreateCompanyProps {
  status: CompanyStatus;
  provisionedAt: Date | null;
  provisioningError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateCompanyProps {
  name?: string;
  slug?: string;
}

function normalizeName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';

  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    throw new CompanyInvalidNameError();
  }

  return name;
}

function normalizeSlug(value: unknown): string {
  const slug = typeof value === 'string' ? value.trim().toLowerCase() : '';

  if (
    slug.length < SLUG_MIN_LENGTH ||
    slug.length > SLUG_MAX_LENGTH ||
    !SLUG_PATTERN.test(slug)
  ) {
    throw new CompanyInvalidSlugError();
  }

  return slug;
}

export class Company {
  readonly id: string;
  readonly createdAt: Date;
  updatedAt: Date;
  provisionedAt: Date | null;
  provisioningError: string | null;
  private _name: string;
  private _slug: string;
  private _status: CompanyStatus;

  private constructor(props: ReconstituteCompanyProps) {
    this.id = props.id;
    this._name = props.name;
    this._slug = props.slug;
    this._status = props.status;
    this.provisionedAt = props.provisionedAt;
    this.provisioningError = props.provisioningError;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  static create(props: CreateCompanyProps): Company {
    const now = new Date();

    return new Company({
      id: props.id,
      name: normalizeName(props.name),
      slug: normalizeSlug(props.slug),
      status: CompanyStatus.PENDING,
      provisionedAt: null,
      provisioningError: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(props: ReconstituteCompanyProps): Company {
    return new Company({
      id: props.id,
      name: normalizeName(props.name),
      slug: normalizeSlug(props.slug),
      status: props.status,
      provisionedAt: props.provisionedAt,
      provisioningError: props.provisioningError,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }

  get name(): string {
    return this._name;
  }

  get slug(): string {
    return this._slug;
  }

  get status(): CompanyStatus {
    return this._status;
  }

  update(changes: UpdateCompanyProps): void {
    if (changes.name === undefined && changes.slug === undefined) {
      throw new CompanyNoChangesError();
    }

    const name =
      changes.name === undefined ? this._name : normalizeName(changes.name);
    const slug =
      changes.slug === undefined ? this._slug : normalizeSlug(changes.slug);

    this._name = name;
    this._slug = slug;
    this.updatedAt = new Date();
  }

  markActive(): void {
    const now = new Date();

    this._status = CompanyStatus.ACTIVE;
    this.provisionedAt = now;
    this.provisioningError = null;
    this.updatedAt = now;
  }

  confirmActive(): void {
    this._status = CompanyStatus.ACTIVE;
    this.provisioningError = null;
    this.updatedAt = new Date();
  }

  markFailed(reason: string): void {
    const message = reason.trim();

    this._status = CompanyStatus.FAILED;
    this.provisionedAt = null;
    this.provisioningError =
      message.length > 0 ? message : UNKNOWN_PROVISIONING_ERROR;
    this.updatedAt = new Date();
  }
}
