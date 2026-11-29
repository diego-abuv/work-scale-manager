import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Company } from '../../domain/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../../domain/company.repository.port.js';
import { CreateCompanyCommand } from '../commands/create-company.command.js';

@Injectable()
export class CreateCompanyUseCase {
  constructor(
    @Inject(COMPANY_REPOSITORY) private readonly repo: ICompanyRepository,
  ) {}

  async execute(command: CreateCompanyCommand): Promise<Company> {
    const company = Company.create({
      id: randomUUID(),
      name: command.name,
      slug: command.slug,
    });

    return this.repo.create(company);
  }
}
