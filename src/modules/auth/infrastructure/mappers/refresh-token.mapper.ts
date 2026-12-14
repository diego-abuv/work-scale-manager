import type { RefreshToken as PrismaRefreshToken } from '../../../../generated/prisma-tenant/index.js';
import { RefreshToken } from '../../domain/refresh-token.entity.js';

export function toDomain(record: PrismaRefreshToken): RefreshToken {
  return RefreshToken.reconstitute({
    id: record.id,
    userId: record.userId,
    tokenHash: record.tokenHash,
    expiresAt: record.expiresAt,
    revokedAt: record.revokedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

export function toPersistence(token: RefreshToken): {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
} {
  return {
    id: token.id,
    userId: token.userId,
    tokenHash: token.tokenHash,
    expiresAt: token.expiresAt,
    revokedAt: token.revokedAt,
  };
}
