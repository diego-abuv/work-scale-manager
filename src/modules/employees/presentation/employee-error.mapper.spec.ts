import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  EmployeeEmailTakenError,
  EmployeeNotFoundError,
} from '../domain/errors/employee.errors.js';
import { mapEmployeeError } from './employee-error.mapper.js';
describe('mapEmployeeError', () => {
  it('maps', () => {
    expect(() => mapEmployeeError(new EmployeeNotFoundError())).toThrow(
      NotFoundException,
    );
    expect(() => mapEmployeeError(new EmployeeEmailTakenError())).toThrow(
      ConflictException,
    );
  });
});
