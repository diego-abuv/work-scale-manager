import { InvalidTenantSchemaError } from './tenant.errors.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class TenantSchema {
  private constructor(private readonly schemaName: string) {}

  static isValidUuid(value: unknown): value is string {
    return typeof value === 'string' && UUID_PATTERN.test(value);
  }

  static fromCompanyId(companyId: string): TenantSchema {
    if (typeof companyId !== 'string' || !UUID_PATTERN.test(companyId)) {
      throw new InvalidTenantSchemaError();
    }

    return new TenantSchema(
      `tenant_${companyId.toLowerCase().replaceAll('-', '')}`,
    );
  }

  get name(): string {
    return this.schemaName;
  }

  toString(): string {
    return this.schemaName;
  }
}
