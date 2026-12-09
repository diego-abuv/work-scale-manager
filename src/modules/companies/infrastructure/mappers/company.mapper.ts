import type { Company as CompanyRecord } from '../../../../generated/prisma-global/index.js';
import { Company, CompanyStatus } from '../../domain/company.entity.js';

export function toDomain(record: CompanyRecord): Company {
  return Company.reconstitute({
    id: record.id,
    name: record.name,
    slug: record.slug,
    status: record.status as CompanyStatus,
    provisionedAt: record.provisionedAt,
    provisioningError: record.provisioningError,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

export function toPersistence(company: Company): {
  id: string;
  name: string;
  slug: string;
  status: CompanyStatus;
  provisionedAt: Date | null;
  provisioningError: string | null;
} {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    status: company.status,
    provisionedAt: company.provisionedAt,
    provisioningError: company.provisioningError,
  };
}
