# AGENTS.md

Guia para agentes de IA e colaboradores que trabalham neste repositório.
Mantenha este arquivo enxuto e atualizado. O escopo detalhado fica em `docs/SCOPE.md`.

## Visão geral

API NestJS (ESM) para gestão de escalas/jornada de trabalho, multi-tenant
(schema por tenant), voltada para empresas/RH. Contexto legal: PEC 221/19
(fim da escala 6x1, jornada 44h -> 40h).

## Stack

- Node.js v24, TypeScript, ESM (`"type": "module"`)
- NestJS 12 · Prisma 7 · PostgreSQL
- JWT + RBAC (planejado) · class-validator · Swagger · Vitest

## Comandos

```bash
npm run start:dev     # dev com watch
npm run build         # build de produção
npm run start:prod    # roda dist/ (node dist/main)
npm run lint          # eslint src/ test/
npm run type-check    # tsc --noEmit
npm run format        # prettier
npm run test          # testes unitários (vitest)
npm run test:watch
npm run test:cov
npm run test:e2e
```

Banco local:

```bash
docker compose up -d              # sobe o Postgres
docker compose down               # para
docker compose down -v            # para e apaga os dados
npm run prisma:migrate:global     # migrações do schema global (public)
npm run prisma:migrate:tenant     # gera migrações do schema tenant
npm run prisma:generate           # gera os dois clients Prisma
```

## Arquitetura

Clean Architecture. Cada módulo em `src/modules/<modulo>/` tem:

- `domain/` — entidades, value objects, interfaces de repositório (sem framework)
- `application/` — use cases (regra de negócio)
- `infrastructure/` — repositórios Prisma e adaptadores
- `presentation/` — controllers e DTOs

Direção das dependências: `presentation -> application -> domain` e
`infrastructure -> domain`. O `domain` não depende de nada externo.

## Multi-tenant (estado atual)

- Dois schemas Prisma: `prisma/global` (`public`, só `Company`) e
  `prisma/tenant` (`tenant_<uuid>`). Configs: `prisma7.config.ts` e
  `prisma7.tenant.config.ts`.
- `Company` é dado global; não aplicar `TenantContext` no módulo `companies`.
- `TenantContext` (AsyncLocalStorage) já existe como primitiva, mas ainda não
  tem produtor: falta auth JWT/RBAC e `TenantInterceptor`.
- Ainda não existem `TenantPrismaService`, modelos/migrações do tenant,
  provisionamento de empresa nem `User`.
- Planejado: `TenantInterceptor` popula o contexto a partir do JWT;
  `TenantPrismaService` devolve um client por tenant (`PrismaPg(..., { schema })`)
  com cache LRU e `$disconnect()` ao evictar.
- Provisionamento deverá aplicar os `prisma/tenant/migrations/**/migration.sql`
  via conexão `pg` crua, com `search_path` no novo schema.
- Nunca use `slug` como nome de schema.
- Nome de schema sempre derivado de UUID validado (evita SQL injection).

## Prisma 7

- O client exige **driver adapter**: `new PrismaClient({ adapter: new PrismaPg(...) })`.
- Clients gerados em `src/generated/prisma-global` e `src/generated/prisma-tenant`.
- Imports dos clients usam extensão `.js` (ESM).
- `src/generated/**` não é lintado (configurado no `eslint.config.mjs`).

## Convenções

- **ESM:** imports relativos usam extensão `.js` (ex.: `./app.module.js`).
- **TDD:** escreva o teste antes. Testes espelham a estrutura de `src/`.
- **Sem comentários** no código, salvo quando indispensável.
- **Validação:** toda entrada externa passa por DTO com `class-validator`.
- **Segredos:** nunca commitar `.env`. Usar `.env.example` como template.
- **Formatação:** rodar `npm run format` e `npm run lint` antes de finalizar.

## Verificação antes de concluir uma tarefa

1. `npm run lint`
2. `npm run type-check`
3. `npx prettier --check "src/**/*.ts" "test/**/*.ts"`
4. `npm run test`
5. `npm run test:e2e`
6. `npm run test:cov` (thresholds: statements 90%, branches 85%, functions 90%, lines 90%)
7. `npm run build`

## Política de cobertura de testes

- **Thresholds mínimos** (configurados em `vitest.config.ts`):
  - Statements: 90%
  - Branches: 85%
  - Functions: 90%
  - Lines: 90%
- **Exclusões**: `src/main.ts`, `src/app.module.ts`, `src/**/*.module.ts`, `src/**/*.dto.ts`, `src/**/*.entity.ts`, `src/generated/**`, `test/**`.
- **Cobertura alvo**: camadas `domain`, `application` e `shared` (regras de negócio).
- **e2e**: testa contratos HTTP; não compõe cobertura de código.
- **TDD**: teste unitário antes da implementação; e2e após estabilizar a rota.
- **`npm run test:cov`** deve passar no CI local antes de push.
