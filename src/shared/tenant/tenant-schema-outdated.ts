const OUTDATED_TENANT_CODES = new Set(['P2021', 'P2022']);

export function isTenantSchemaOutdatedError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    OUTDATED_TENANT_CODES.has(error.code)
  );
}
