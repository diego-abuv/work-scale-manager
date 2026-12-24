export class EmployeeNotFoundError extends Error {
  constructor(m = 'Employee not found') {
    super(m);
    this.name = 'EmployeeNotFoundError';
  }
}
export class EmployeeEmailTakenError extends Error {
  constructor() {
    super('Employee email already in use');
    this.name = 'EmployeeEmailTakenError';
  }
}
export class EmployeeDocumentTakenError extends Error {
  constructor() {
    super('Employee document already in use');
    this.name = 'EmployeeDocumentTakenError';
  }
}
export class EmployeeInvalidError extends Error {
  constructor(m: string) {
    super(m);
    this.name = 'EmployeeInvalidError';
  }
}
export class EmployeeDepartmentNotFoundError extends Error {
  constructor() {
    super('Department not found');
    this.name = 'EmployeeDepartmentNotFoundError';
  }
}
export class EmployeeDepartmentInactiveError extends Error {
  constructor() {
    super('Department is inactive');
    this.name = 'EmployeeDepartmentInactiveError';
  }
}
