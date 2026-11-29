import type { Company as CompanyRecord } from '../../../../generated/prisma-global/index.js';
import { Company } from '../../domain/company.entity.js';

export function toDomain(record: CompanyRecord): Company {
  return Company.reconstitute({
    id: record.id,
    name: record.name,
    slug: record.slug,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

export function toPersistence(company: Company): {
  id: string;
  name: string;
  slug: string;
} {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
  };
}
