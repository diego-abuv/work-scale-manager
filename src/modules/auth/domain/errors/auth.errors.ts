export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password');
    this.name = 'InvalidCredentialsError';
  }
}

export class UserEmailTakenError extends Error {
  constructor() {
    super('Email already in use');
    this.name = 'UserEmailTakenError';
  }
}

export class UserNotFoundError extends Error {
  constructor() {
    super('User not found');
    this.name = 'UserNotFoundError';
  }
}

export class UserEmployeeNotFoundError extends Error {
  constructor() {
    super('Employee not found');
    this.name = 'UserEmployeeNotFoundError';
  }
}

export class CannotBlockSelfError extends Error {
  constructor() {
    super('You cannot block your own user');
    this.name = 'CannotBlockSelfError';
  }
}

export class CannotDeleteSelfError extends Error {
  constructor() {
    super('You cannot delete your own user');
    this.name = 'CannotDeleteSelfError';
  }
}

export class UserInvalidEmailError extends Error {
  constructor() {
    super('User email must be a valid email address');
    this.name = 'UserInvalidEmailError';
  }
}

export class UserInvalidRoleError extends Error {
  constructor() {
    super('User role must be ADMIN, HR or EMPLOYEE');
    this.name = 'UserInvalidRoleError';
  }
}

export class UserInvalidPasswordHashError extends Error {
  constructor() {
    super('User password hash must not be empty');
    this.name = 'UserInvalidPasswordHashError';
  }
}

export class UserInvalidPasswordError extends Error {
  constructor(violations: string[] = []) {
    super(
      violations.length > 0
        ? `Invalid password: ${violations.join('; ')}`
        : 'Invalid password',
    );
    this.name = 'UserInvalidPasswordError';
  }
}

export class InvalidRefreshTokenError extends Error {
  constructor() {
    super('Invalid or expired refresh token');
    this.name = 'InvalidRefreshTokenError';
  }
}

export class TenantNotProvisionedError extends Error {
  constructor() {
    super(
      'Company not found or tenant not provisioned — create the company first',
    );
    this.name = 'TenantNotProvisionedError';
  }
}

export class RefreshTokenInvalidTokenHashError extends Error {
  constructor() {
    super('Refresh token hash must not be empty');
    this.name = 'RefreshTokenInvalidTokenHashError';
  }
}

export class RefreshTokenInvalidUserIdError extends Error {
  constructor() {
    super('Refresh token user id must not be empty');
    this.name = 'RefreshTokenInvalidUserIdError';
  }
}

export class RefreshTokenInvalidExpiresAtError extends Error {
  constructor() {
    super('Refresh token expiration must be a valid future date');
    this.name = 'RefreshTokenInvalidExpiresAtError';
  }
}

export class UserEmployeeRequiredError extends Error {
  constructor() {
    super('EMPLOYEE users must be linked to an employee record');
    this.name = 'UserEmployeeRequiredError';
  }
}
