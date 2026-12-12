import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InvalidTenantSchemaError } from '../../../shared/tenant/tenant.errors.js';
import {
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  RefreshTokenRevokedError,
  UserEmailTakenError,
  UserInvalidEmailError,
  UserInvalidPasswordError,
  UserInvalidRoleError,
} from '../domain/errors/auth.errors.js';
import { mapAuthError } from './auth-error.mapper.js';

describe('auth error mapper', () => {
  it('maps invalid credentials to 401', () => {
    expect(() => mapAuthError(new InvalidCredentialsError())).toThrow(
      UnauthorizedException,
    );
  });

  it('maps an invalid or revoked refresh token to 401', () => {
    expect(() => mapAuthError(new InvalidRefreshTokenError())).toThrow(
      UnauthorizedException,
    );
    expect(() => mapAuthError(new RefreshTokenRevokedError())).toThrow(
      UnauthorizedException,
    );
  });

  it('maps a taken email to 409', () => {
    expect(() => mapAuthError(new UserEmailTakenError())).toThrow(
      ConflictException,
    );
  });

  it('maps domain validation errors to 400', () => {
    expect(() => mapAuthError(new UserInvalidEmailError())).toThrow(
      BadRequestException,
    );
    expect(() => mapAuthError(new UserInvalidRoleError())).toThrow(
      BadRequestException,
    );
    expect(() => mapAuthError(new UserInvalidPasswordError())).toThrow(
      BadRequestException,
    );
  });

  it('maps an invalid company id to 400', () => {
    expect(() => mapAuthError(new InvalidTenantSchemaError())).toThrow(
      BadRequestException,
    );
  });

  it('rethrows unknown errors', () => {
    const error = new Error('boom');

    expect(() => mapAuthError(error)).toThrow(error);
  });
});
