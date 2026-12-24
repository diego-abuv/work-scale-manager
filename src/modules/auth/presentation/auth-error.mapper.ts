import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InvalidTenantSchemaError } from '../../../shared/tenant/tenant.errors.js';
import {
  CannotBlockSelfError,
  CannotDeleteSelfError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  RefreshTokenInvalidExpiresAtError,
  RefreshTokenInvalidTokenHashError,
  RefreshTokenInvalidUserIdError,
  UserEmailTakenError,
  UserEmployeeNotFoundError,
  UserEmployeeRequiredError,
  UserNotFoundError,
  UserInvalidEmailError,
  UserInvalidPasswordError,
  UserInvalidPasswordHashError,
  UserInvalidRoleError,
} from '../domain/errors/auth.errors.js';

export function mapAuthError(error: unknown): never {
  if (error instanceof InvalidCredentialsError) {
    throw new UnauthorizedException('Invalid email or password');
  }
  if (error instanceof InvalidRefreshTokenError) {
    throw new UnauthorizedException(error.message);
  }
  if (
    error instanceof CannotBlockSelfError ||
    error instanceof CannotDeleteSelfError
  ) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof UserNotFoundError) {
    throw new NotFoundException(error.message);
  }
  if (
    error instanceof UserEmployeeNotFoundError ||
    error instanceof UserEmployeeRequiredError
  ) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof UserEmailTakenError) {
    throw new ConflictException('Email already in use');
  }
  if (
    error instanceof UserInvalidEmailError ||
    error instanceof UserInvalidRoleError ||
    error instanceof UserInvalidPasswordError ||
    error instanceof UserInvalidPasswordHashError ||
    error instanceof RefreshTokenInvalidTokenHashError ||
    error instanceof RefreshTokenInvalidUserIdError ||
    error instanceof RefreshTokenInvalidExpiresAtError
  ) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof InvalidTenantSchemaError) {
    throw new BadRequestException(error.message);
  }

  throw error;
}
