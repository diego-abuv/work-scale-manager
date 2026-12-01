import { describe, expect, it } from 'vitest';
import { InvalidTenantSchemaError } from './tenant.errors.js';
import { TenantSchema } from './tenant-schema.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

describe('TenantSchema', () => {
  it('derives the schema name from a validated uuid', () => {
    const schema = TenantSchema.fromCompanyId(COMPANY_ID);

    expect(schema.name).toBe('tenant_c03843c51913429f9c46574ecf64737f');
    expect(schema.toString()).toBe(schema.name);
    expect(schema.name).toHaveLength(39);
  });

  it('normalizes uppercase uuids', () => {
    const schema = TenantSchema.fromCompanyId(COMPANY_ID.toUpperCase());

    expect(schema.name).toBe('tenant_c03843c51913429f9c46574ecf64737f');
  });

  it.each([
    '',
    'not-a-uuid',
    'c03843c5-1913-429f-9c46-574ecf64737',
    'c03843c5-1913-429f-9c46-574ecf64737f-extra',
    '{c03843c5-1913-429f-9c46-574ecf64737f}',
    'c03843c51913429f9c46574ecf64737f',
    '00000000-0000-0000-0000-000000000000',
  ])('rejects invalid uuid %j', (value) => {
    expect(() => TenantSchema.fromCompanyId(value)).toThrow(
      InvalidTenantSchemaError,
    );
  });

  it('rejects non-string values', () => {
    expect(() =>
      TenantSchema.fromCompanyId(undefined as unknown as string),
    ).toThrow(InvalidTenantSchemaError);
  });
});
