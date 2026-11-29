import { Inject, Injectable } from '@nestjs/common';
import { Company } from '../../domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../domain/company.repository.port.js';
import { CompanyNotFoundError } from '../../domain/errors/company.errors.js';
import { UpdateCompanyCommand } from '../commands/update-company.command.js';

@Injectable()
export class UpdateCompanyUseCase {
  constructor(
    @Inject(COMPANY_REPOSITORY) private readonly repo: ICompanyRepository,
  ) {}

  async execute(command: UpdateCompanyCommand): Promise<Company> {
    const company = await this.repo.findById(command.id);
    if (!company) throw new CompanyNotFoundError();

    company.update({ name: command.name, slug: command.slug });

    return this.repo.update(company);
  }
}
