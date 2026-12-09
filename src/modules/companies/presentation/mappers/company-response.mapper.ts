import { Company } from '../../domain/company.entity.js';
import { CompanyResponseDto } from '../dtos/company.response.dto.js';

export function toCompanyResponse(company: Company): CompanyResponseDto {
  const response = new CompanyResponseDto();
  response.id = company.id;
  response.name = company.name;
  response.slug = company.slug;
  response.status = company.status;
  response.provisionedAt = company.provisionedAt;
  response.createdAt = company.createdAt;
  response.updatedAt = company.updatedAt;
  return response;
}
