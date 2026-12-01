import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CompanyInvalidNameError,
  CompanyInvalidSlugError,
  CompanyNoChangesError,
  CompanyNotFoundError,
  CompanyProvisioningFailedError,
  CompanySlugTakenError,
} from '../domain/errors/company.errors.js';

export function mapCompanyError(error: unknown): never {
  if (error instanceof CompanyNotFoundError) {
    throw new NotFoundException();
  }
  if (error instanceof CompanySlugTakenError) {
    throw new ConflictException('Slug already in use');
  }
  if (error instanceof CompanyProvisioningFailedError) {
    throw new ServiceUnavailableException('Company provisioning failed');
  }
  if (
    error instanceof CompanyInvalidNameError ||
    error instanceof CompanyInvalidSlugError ||
    error instanceof CompanyNoChangesError
  ) {
    throw new BadRequestException(error.message);
  }

  throw error;
}
