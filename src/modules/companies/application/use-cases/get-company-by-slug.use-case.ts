import { Inject, Injectable } from '@nestjs/common';
import { Company } from '../../domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../domain/company.repository.port.js';

@Injectable()
export class GetCompanyBySlugUseCase {
  constructor(
    @Inject(COMPANY_REPOSITORY) private readonly repo: ICompanyRepository,
  ) {}

  async execute(slug: string): Promise<Company | null> {
    return this.repo.findBySlug(slug);
  }
}
