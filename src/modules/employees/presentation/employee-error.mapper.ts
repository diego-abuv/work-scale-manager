import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  EmployeeDepartmentInactiveError,
  EmployeeDepartmentNotFoundError,
  EmployeeDocumentTakenError,
  EmployeeEmailTakenError,
  EmployeeInvalidError,
  EmployeeNotFoundError,
} from '../domain/errors/employee.errors.js';
export function mapEmployeeError(error: unknown): never {
  if (error instanceof EmployeeNotFoundError)
    throw new NotFoundException(error.message);
  if (
    error instanceof EmployeeEmailTakenError ||
    error instanceof EmployeeDocumentTakenError
  )
    throw new ConflictException(error.message);
  if (
    error instanceof EmployeeInvalidError ||
    error instanceof EmployeeDepartmentNotFoundError ||
    error instanceof EmployeeDepartmentInactiveError
  )
    throw new BadRequestException(error.message);
  throw error;
}
