import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { InvalidTenantSchemaError } from '../../../shared/tenant/tenant.errors.js';
import {
  InvalidCredentialsError,
  UserEmailTakenError,
  UserInvalidEmailError,
  UserInvalidPasswordError,
  UserInvalidPasswordHashError,
  UserInvalidRoleError,
} from '../domain/errors/auth.errors.js';

export function mapAuthError(error: unknown): never {
  if (error instanceof InvalidCredentialsError) {
    throw new UnauthorizedException('Invalid email or password');
  }
  if (error instanceof UserEmailTakenError) {
    throw new ConflictException('Email already in use');
  }
  if (
    error instanceof UserInvalidEmailError ||
    error instanceof UserInvalidRoleError ||
    error instanceof UserInvalidPasswordError ||
    error instanceof UserInvalidPasswordHashError
  ) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof InvalidTenantSchemaError) {
    throw new BadRequestException(error.message);
  }

  throw error;
}
