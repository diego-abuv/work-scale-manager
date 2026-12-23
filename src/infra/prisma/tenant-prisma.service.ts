import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { LRUCache } from 'lru-cache';
import { PrismaClient } from '../../generated/prisma-tenant/index.js';
import { TenantContext } from '../../shared/tenant/tenant.context.js';
import { TenantSchema } from '../../shared/tenant/tenant-schema.js';

export const DEFAULT_TENANT_CLIENT_CACHE_MAX = 10;
export const DEFAULT_TENANT_POOL_MAX = 5;

@Injectable()
export class TenantPrismaService implements OnModuleDestroy {
  private readonly cache: LRUCache<string, PrismaClient>;
  private readonly pendingDisconnects = new Set<Promise<void>>();

  constructor(private readonly configService: ConfigService) {
    this.cache = new LRUCache<string, PrismaClient>({
      max:
        configService.get<number>('TENANT_CLIENT_CACHE_MAX') ??
        DEFAULT_TENANT_CLIENT_CACHE_MAX,
      dispose: (client) => this.disconnect(client),
    });
  }

  get client(): PrismaClient {
    const store = TenantContext.store;

    if (!store) {
      throw new Error('Tenant context is not available');
    }

    const schema = TenantSchema.fromCompanyId(store.companyId).name;
    const cachedClient = this.cache.get(schema);

    if (cachedClient) {
      return cachedClient;
    }

    const adapter = new PrismaPg(
      {
        connectionString: this.configService.get<string>('DATABASE_URL')!,
        max:
          this.configService.get<number>('TENANT_POOL_MAX') ??
          DEFAULT_TENANT_POOL_MAX,
      },
      { schema },
    );
    const client = new PrismaClient({ adapter });

    this.cache.set(schema, client);

    return client;
  }

  async onModuleDestroy(): Promise<void> {
    this.cache.clear();
    await Promise.allSettled([...this.pendingDisconnects]);
  }

  private disconnect(client: PrismaClient): void {
    const pending = client
      .$disconnect()
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        this.pendingDisconnects.delete(pending);
      });

    this.pendingDisconnects.add(pending);
  }
}
