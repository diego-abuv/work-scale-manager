import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  DepartmentInvalidNameError,
  DepartmentNameTakenError,
  DepartmentNotFoundError,
} from '../domain/errors/department.errors.js';
export function mapDepartmentError(error: unknown): never {
  if (error instanceof DepartmentNotFoundError)
    throw new NotFoundException(error.message);
  if (error instanceof DepartmentNameTakenError)
    throw new ConflictException(error.message);
  if (error instanceof DepartmentInvalidNameError)
    throw new BadRequestException(error.message);
  throw error;
}
