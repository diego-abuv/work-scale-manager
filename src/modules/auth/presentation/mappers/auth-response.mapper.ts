import type { AuthenticatedUser } from '../../../../shared/auth/authenticated-user.js';
import type { LoginResult } from '../../application/use-cases/login.use-case.js';
import { User } from '../../domain/user.entity.js';
import {
  AuthMeResponseDto,
  LoginResponseDto,
  LoginUserDto,
  UserResponseDto,
} from '../dtos/auth.response.dto.js';

export function toUserResponse(user: User): UserResponseDto {
  const response = new UserResponseDto();
  response.id = user.id;
  response.email = user.email;
  response.role = user.role;
  response.employeeId = user.employeeId;
  response.createdAt = user.createdAt;
  response.updatedAt = user.updatedAt;
  return response;
}

export function toLoginResponse(
  result: LoginResult,
  expiresIn: string,
  refreshExpiresIn: string,
): LoginResponseDto {
  const response = new LoginResponseDto();
  response.accessToken = result.accessToken;
  response.refreshToken = result.refreshToken;
  response.tokenType = 'Bearer';
  response.expiresIn = expiresIn;
  response.refreshExpiresIn = refreshExpiresIn;
  const user = new LoginUserDto();
  user.id = result.user.id;
  user.email = result.user.email;
  user.role = result.user.role;
  user.companyId = result.user.companyId;
  response.user = user;
  return response;
}

export function toAuthMeResponse(user: AuthenticatedUser): AuthMeResponseDto {
  const response = new AuthMeResponseDto();
  response.userId = user.userId;
  response.companyId = user.companyId;
  response.email = user.email;
  response.role = user.role;
  return response;
}
