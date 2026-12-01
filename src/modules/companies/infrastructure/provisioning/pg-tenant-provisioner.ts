import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { ITenantProvisioner } from '../../domain/tenant-provisioner.port.js';
import { TenantMigrationRunner } from './tenant-migration.runner.js';

@Injectable()
export class PgTenantProvisioner implements ITenantProvisioner {
  private readonly runner: TenantMigrationRunner;

  constructor(configService: ConfigService) {
    this.runner = new TenantMigrationRunner({
      connectionString: configService.get<string>('DATABASE_URL')!,
      migrationsDir: resolve(process.cwd(), 'prisma/tenant/migrations'),
    });
  }

  async provision(schema: TenantSchema): Promise<void> {
    await this.runner.run(schema);
  }
}
