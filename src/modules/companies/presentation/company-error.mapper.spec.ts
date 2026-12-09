import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  CompanyInvalidNameError,
  CompanyInvalidSlugError,
  CompanyNoChangesError,
  CompanyNotFoundError,
  CompanyProvisioningFailedError,
  CompanySlugTakenError,
} from '../domain/errors/company.errors.js';
import { mapCompanyError } from './company-error.mapper.js';

describe('mapCompanyError', () => {
  it('maps not found to 404', () => {
    expect(() => mapCompanyError(new CompanyNotFoundError())).toThrow(
      NotFoundException,
    );
  });

  it('maps slug conflict to 409', () => {
    expect(() => mapCompanyError(new CompanySlugTakenError())).toThrow(
      ConflictException,
    );
  });

  it.each([
    new CompanyInvalidNameError(),
    new CompanyInvalidSlugError(),
    new CompanyNoChangesError(),
  ])('maps %s to 400', (error) => {
    expect(() => mapCompanyError(error)).toThrow(BadRequestException);
  });

  it('maps provisioning failures to 503', () => {
    expect(() =>
      mapCompanyError(new CompanyProvisioningFailedError('id')),
    ).toThrow(ServiceUnavailableException);
  });

  it('rethrows unknown errors', () => {
    const error = new Error('unexpected');

    expect(() => mapCompanyError(error)).toThrow(error);
  });
});
