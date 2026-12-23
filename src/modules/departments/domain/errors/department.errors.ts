export class DepartmentNotFoundError extends Error {
  constructor() {
    super('Department not found');
    this.name = 'DepartmentNotFoundError';
  }
}
export class DepartmentNameTakenError extends Error {
  constructor() {
    super('Department name already in use');
    this.name = 'DepartmentNameTakenError';
  }
}
export class DepartmentInvalidNameError extends Error {
  constructor() {
    super('Department name must not be empty');
    this.name = 'DepartmentInvalidNameError';
  }
}
