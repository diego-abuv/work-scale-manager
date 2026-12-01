import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import { PgTenantProvisioner } from './pg-tenant-provisioner.js';
import { TenantMigrationRunner } from './tenant-migration.runner.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

describe('PgTenantProvisioner', () => {
  let runSpy: ReturnType<typeof vi.spyOn>;
  let configService: ConfigService;

  beforeEach(() => {
    runSpy = vi
      .spyOn(TenantMigrationRunner.prototype, 'run')
      .mockResolvedValue(undefined);
    configService = {
      get: vi.fn(() => 'postgresql://localhost:5432/workscale'),
    } as unknown as ConfigService;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads DATABASE_URL and delegates to the migration runner', async () => {
    const provisioner = new PgTenantProvisioner(configService);
    const schema = TenantSchema.fromCompanyId(COMPANY_ID);

    await provisioner.provision(schema);

    expect(configService.get).toHaveBeenCalledWith('DATABASE_URL');
    expect(runSpy).toHaveBeenCalledWith(schema);
  });
});
