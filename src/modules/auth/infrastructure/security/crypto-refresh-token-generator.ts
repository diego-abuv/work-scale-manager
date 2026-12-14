import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type {
  IRefreshTokenGenerator,
  RefreshTokenPair,
} from '../../domain/refresh-token-generator.port.js';

@Injectable()
export class CryptoRefreshTokenGenerator implements IRefreshTokenGenerator {
  generate(): RefreshTokenPair {
    const token = randomBytes(32).toString('base64url');

    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
