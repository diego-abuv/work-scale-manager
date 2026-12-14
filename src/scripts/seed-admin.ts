import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { SeedAdminUseCase } from '../modules/auth/application/use-cases/seed-admin.use-case.js';

interface SeedAdminArgs {
  companyId: string;
  email: string;
  password: string;
}

const USAGE =
  'Usage: npm run seed:admin -- --company-id <uuid> --email <email> --password <password>';

function parseArgs(argv: string[]): SeedAdminArgs {
  const args: Partial<SeedAdminArgs> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];

    if (flag === '--company-id' && value !== undefined) {
      args.companyId = value;
      index += 1;
    } else if (flag === '--email' && value !== undefined) {
      args.email = value;
      index += 1;
    } else if (flag === '--password' && value !== undefined) {
      args.password = value;
      index += 1;
    }
  }

  if (!args.companyId || !args.email || !args.password) {
    throw new Error(`Missing required arguments.\n${USAGE}`);
  }

  return args as SeedAdminArgs;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const result = await app.get(SeedAdminUseCase).execute(args);

    if (result.created) {
      console.log(`Admin created for tenant ${args.companyId}: ${args.email}`);
    } else {
      console.log(
        `Admin already exists for tenant ${args.companyId}: ${args.email}`,
      );
    }
  } finally {
    await app.close();
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
