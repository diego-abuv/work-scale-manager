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
  constructor() {
    super('User password must have at least 8 characters');
    this.name = 'UserInvalidPasswordError';
  }
}
