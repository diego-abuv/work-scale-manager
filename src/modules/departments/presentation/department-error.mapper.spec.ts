import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  DepartmentNameTakenError,
  DepartmentNotFoundError,
} from '../domain/errors/department.errors.js';
import { mapDepartmentError } from './department-error.mapper.js';
describe('mapDepartmentError', () => {
  it('maps errors', () => {
    expect(() => mapDepartmentError(new DepartmentNotFoundError())).toThrow(
      NotFoundException,
    );
    expect(() => mapDepartmentError(new DepartmentNameTakenError())).toThrow(
      ConflictException,
    );
    expect(() => mapDepartmentError(new Error('x'))).toThrow('x');
  });
});
