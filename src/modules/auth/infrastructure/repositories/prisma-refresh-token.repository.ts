import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../../../../infra/prisma/tenant-prisma.service.js';
import type { RefreshToken } from '../../domain/refresh-token.entity.js';
import type { IRefreshTokenRepository } from '../../domain/refresh-token.repository.port.js';
import { toDomain, toPersistence } from '../mappers/refresh-token.mapper.js';

@Injectable()
export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    const record = await this.tenantPrisma.client.refreshToken.findUnique({
      where: { tokenHash },
    });

    return record ? toDomain(record) : null;
  }

  async create(token: RefreshToken): Promise<RefreshToken> {
    const created = await this.tenantPrisma.client.refreshToken.create({
      data: toPersistence(token),
    });

    return toDomain(created);
  }

  async revoke(token: RefreshToken): Promise<RefreshToken> {
    const updated = await this.tenantPrisma.client.refreshToken.update({
      where: { id: token.id },
      data: { revokedAt: token.revokedAt },
    });

    return toDomain(updated);
  }

  async rotate(
    current: RefreshToken,
    replacement: RefreshToken,
  ): Promise<boolean> {
    return this.tenantPrisma.client.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: current.revokedAt ?? new Date() },
      });

      if (count === 0) {
        return false;
      }

      await tx.refreshToken.create({ data: toPersistence(replacement) });
      return true;
    });
  }

  async deleteStale(cutoff: Date): Promise<number> {
    const { count } = await this.tenantPrisma.client.refreshToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }],
      },
    });

    return count;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.tenantPrisma.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
