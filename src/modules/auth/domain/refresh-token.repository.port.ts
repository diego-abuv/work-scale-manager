import type { RefreshToken } from './refresh-token.entity.js';

export const REFRESH_TOKEN_REPOSITORY = Symbol('REFRESH_TOKEN_REPOSITORY');

export interface IRefreshTokenRepository {
  findByTokenHash(tokenHash: string): Promise<RefreshToken | null>;
  create(token: RefreshToken): Promise<RefreshToken>;
  revoke(token: RefreshToken): Promise<RefreshToken>;
  revokeAllForUser(userId: string): Promise<void>;
  rotate(current: RefreshToken, replacement: RefreshToken): Promise<boolean>;
  deleteStale(cutoff: Date): Promise<number>;
}
