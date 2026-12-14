import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type {
  AuthTokenPayload,
  ITokenIssuer,
} from '../../domain/token-issuer.port.js';

@Injectable()
export class JwtTokenIssuer implements ITokenIssuer {
  constructor(private readonly jwtService: JwtService) {}

  async sign(payload: AuthTokenPayload): Promise<string> {
    return this.jwtService.signAsync({
      sub: payload.userId,
      companyId: payload.companyId,
      email: payload.email,
      role: payload.role,
    });
  }
}
