export class InvalidTenantSchemaError extends Error {
  constructor() {
    super('Company id must be a valid UUID');
    this.name = 'InvalidTenantSchemaError';
  }
}

export class TenantMigrationsNotFoundError extends Error {
  constructor() {
    super('No tenant migrations found');
    this.name = 'TenantMigrationsNotFoundError';
  }
}

export class TenantMigrationChecksumMismatchError extends Error {
  constructor(migrationName: string) {
    super(`Checksum mismatch for tenant migration ${migrationName}`);
    this.name = 'TenantMigrationChecksumMismatchError';
  }
}

export class TenantMigrationLedgerMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantMigrationLedgerMismatchError';
  }
}

export class TenantMigrationNotTransactionalError extends Error {
  constructor(migrationName: string, statement: string) {
    super(
      `Tenant migration ${migrationName} contains a non-transactional statement: ${statement}`,
    );
    this.name = 'TenantMigrationNotTransactionalError';
  }
}
