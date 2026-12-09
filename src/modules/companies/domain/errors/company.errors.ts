export class CompanyNotFoundError extends Error {
  constructor() {
    super('Company not found');
    this.name = 'CompanyNotFoundError';
  }
}

export class CompanySlugTakenError extends Error {
  constructor() {
    super('Slug already in use');
    this.name = 'CompanySlugTakenError';
  }
}

export class CompanyInvalidNameError extends Error {
  constructor() {
    super('Company name must have between 2 and 100 characters');
    this.name = 'CompanyInvalidNameError';
  }
}

export class CompanyInvalidSlugError extends Error {
  constructor() {
    super('Company slug must be a kebab-case value with 2 to 50 characters');
    this.name = 'CompanyInvalidSlugError';
  }
}

export class CompanyNoChangesError extends Error {
  constructor() {
    super('At least one field must be provided');
    this.name = 'CompanyNoChangesError';
  }
}

export class CompanyProvisioningFailedError extends Error {
  constructor(
    readonly companyId: string,
    readonly reason?: unknown,
  ) {
    super('Company provisioning failed');
    this.name = 'CompanyProvisioningFailedError';
  }
}
