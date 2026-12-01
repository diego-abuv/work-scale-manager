import { TenantSchema } from '../../../shared/tenant/tenant-schema.js';

export const TENANT_PROVISIONER = Symbol('TENANT_PROVISIONER');

export interface ITenantProvisioner {
  provision(schema: TenantSchema): Promise<void>;
}
