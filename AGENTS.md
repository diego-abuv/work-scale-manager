# AGENTS.md

Guia para agentes de IA e colaboradores que trabalham neste repositório:
regras de trabalho, comandos, convenções e verificação. Mantenha este arquivo
enxuto e atualizado. A especificação do sistema (o que já existe, o que será
implementado e as decisões de arquitetura) fica em `docs/SCOPE.md`.

## Visão geral

API NestJS (ESM) para gestão de escalas/jornada de trabalho, multi-tenant
(schema por tenant), voltada para empresas/RH. Contexto legal: PEC 221/19
(fim da escala 6x1, jornada 44h -> 40h).

## Stack

- Node.js v24, TypeScript, ESM (`"type": "module"`)
- NestJS 12 · Prisma 7 · PostgreSQL
- JWT + RBAC · class-validator · Swagger · Vitest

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
npm run test:e2e      # E2E com PostgreSQL real (workscale_test)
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

E2E:

- `.env.test` (local/gitignored) define `TEST_DATABASE_URL` para
  `workscale_test`; `.env.test.example` é o template.
- `test/setup/global-setup.ts` cria o banco, roda `prisma migrate deploy` e
  recusa banco cujo nome não termine em `_test`.
- Nunca usar `DATABASE_URL` de desenvolvimento como fallback no E2E.

## Arquitetura

Clean Architecture. Cada módulo em `src/modules/<modulo>/` tem:

- `domain/` — entidades, value objects, erros e interfaces de repositório
- `application/` — use cases (uma operação por arquivo) e commands
- `infrastructure/` — repositórios Prisma/pg e mappers Prisma <-> domínio
- `presentation/` — controllers, DTOs e mappers domínio -> resposta/erro HTTP

Direção das dependências: `presentation -> application -> domain` e
`infrastructure -> domain`. O `domain` não depende de framework, Prisma ou HTTP.

Convenções:

- **UseCase** para operação de negócio/transação; **Application Service** só para
  fachada de leitura/CRUD sem regra própria. Não manter os dois para a mesma regra.
- **Domain Service** só para regra que cruza agregados, sem I/O.
- Invariantes e normalização ficam na entidade; existência/autorização/transação
  ficam no use case; constraints e tradução `P2002`/`P2025` ficam no repositório.
- Não duplicar DTO em `application` e `presentation`; o DTO HTTP vira command.
- `companies` usa use cases separados, não `CompanyService`.

## Multi-tenant (estado atual)

- Dois schemas Prisma: `prisma/global` (`public`, `Company`) e
  `prisma/tenant` (modelos do MVP + migrations). Configs: `prisma7.config.ts` e
  `prisma7.tenant.config.ts`.
- `Company` é dado global; não aplicar `TenantContext` no módulo `companies`.
- `TenantContext` (AsyncLocalStorage) guarda `companyId`, não o nome do schema.
  Produtores: cada use case de auth abre o próprio `TenantContext.run` a
  partir do `companyId` do comando (use case autossuficiente, sem depender de
  quem chamou — necessário para o seed, que roda fora de HTTP); o
  `TenantInterceptor` estabelece o contexto em rotas HTTP autenticadas a
  partir do JWT; e o `JwtStrategy` abre contexto para revalidar o usuário no
  banco a cada requisição. Em rotas autenticadas o contexto do use case é
  aninhado no do interceptor, com o mesmo `companyId`.
- `TenantPrismaService` já existe
  (`src/infra/prisma/tenant-prisma.service.ts`, registrado/exportado no
  `PrismaModule`) e tem consumidor desde a Fase 2.1: o repositório de
  usuários do tenant (`PrismaUserRepository`).
- Nome do schema: `tenant_` + UUID **sem hífens** (39 chars), sempre derivado de
  UUID validado por `TenantSchema`. Nunca use `slug` como nome de schema.
- `Company.status` (`PENDING`/`ACTIVE`/`FAILED`) + `provisionedAt` +
  `provisioningError` rastreiam o provisionamento e permitem retry.
- `POST /companies` cria a empresa `PENDING`, provisiona e retorna `ACTIVE`; em
  falha persiste `FAILED` e responde `503`. `POST /companies/:id/provision`
  refaz o provisionamento de forma idempotente — roda o runner mesmo em
  empresa já `ACTIVE`, aplicando só as migrations pendentes (sem alterar o
  `provisionedAt` original).
- Provisionamento: ledger `_tenant_migrations`, lock consultivo, transação única
  para `CREATE SCHEMA` + migrations, `search_path` no schema novo, validação de
  checksum e rollback atômico. Migration não transacional é proibida.
- O runner lê `prisma/tenant/migrations` em runtime; o Dockerfile copia esse
  diretório para a imagem de produção.
- `TenantPrismaService` devolve um client por tenant
  (`PrismaPg(..., { schema })`) com cache LRU (máx. `TENANT_CLIENT_CACHE_MAX`, padrão 10 clients) e
  `$disconnect()` ao evictar e no shutdown do módulo.
- Auth (Fase 2.1): `POST /auth/login` recebe `{ companyId, email, password }`
  e emite JWT com `companyId` e `role`; `JwtAuthGuard` + `RolesGuard`
  (`@Roles`) protegem as rotas de tenant; `/companies` exige o header
  `x-admin-key` (`ADMIN_API_KEY`, admin global/operador). O primeiro ADMIN
  de um tenant é criado com `npm run seed:admin` (idempotente, sem subir a
  API). O login devolve também um refresh token opaco, guardado no tenant
  só como hash SHA-256, com rotação a cada uso (`POST /auth/refresh`) e
  revogação no logout (`POST /auth/logout`).
- Hardening de auth: rate limit por IP em login/refresh (`@nestjs/throttler`),
  reprovisionamento automático de tenants `ACTIVE` na subida, em segundo
  plano sem bloquear o `listen` (`AUTO_REPROVISION_ON_BOOT`), pool por tenant
  limitado (`TENANT_POOL_MAX`, padrão 5) e cache de clients limitado
  (`TENANT_CLIENT_CACHE_MAX`, padrão 10), rotação atômica de refresh com revogação de todas as sessões em
  caso de reuso, `ValidationPipe` global com `whitelist`, login com 401
  genérico (e comparação bcrypt dummy) para empresa inexistente/não `ACTIVE`
  ou e-mail desconhecido, e limpeza periódica de refresh tokens antigos.
- `prisma7.tenant.config.ts` monta a URL com `new URL()` + `searchParams`, nunca
  concatenando `?schema=`.

## Prisma 7

- O client exige **driver adapter**: `new PrismaClient({ adapter: new PrismaPg(...) })`.
- Clients gerados em `src/generated/prisma-global` e `src/generated/prisma-tenant`.
- Imports dos clients usam extensão `.js` (ESM).
- `src/generated/**` não é lintado (configurado no `eslint.config.mjs`).

## Convenções

- **ESM:** imports relativos usam extensão `.js` (ex.: `./app.module.js`).
- **TDD:** escreva o teste antes. Testes espelham a estrutura de `src/`.
- **Sem comentários** no código, salvo quando indispensável.
- **Validação:** toda entrada externa passa por DTO com `class-validator`
  (`ValidationPipe` global com `whitelist` + `transform`, no bootstrap e no
  setup E2E).
- **Segredos:** nunca commitar `.env` ou segredos. Usar `.env.example` como template.
- **Formatação:** rodar `npm run format` e `npm run lint` antes de finalizar.
- **Entidades ricas** no domain, sem dependência de framework.
- **Schema de tenant** sempre derivado de UUID validado (`TenantSchema`);
  nunca usar `slug` como nome de schema.

## Segurança e dependências

- JWT com expiração e refresh token (só hash no banco, rotação a cada uso).
- Senhas com bcrypt e política de senha forte (ver `docs/SCOPE.md` §4.5).
- RBAC por guard em toda rota de tenant; `/companies` só com `x-admin-key`.
- Validação/sanitização de toda entrada.
- Dependências só em versões **sem vulnerabilidade conhecida**; ao atualizar
  ou adicionar pacote, conferir advisories e preferir a versão corrigida.

## Commits e pull requests

- Commits **separados, um por responsabilidade** — nunca unificar vários
  commits locais em um único commit remoto ao publicar; publicar commit por
  commit, preservando o histórico separado também no remoto.
- Mensagem em **inglês**, padrão conventional commits (`feat`, `fix`, `chore`,
  `docs` etc.), descritiva do que o commit contempla, sem referências a
  revisão de terceiros.
- Título e descrição de PR refletem **tudo** que a branch de origem tem de
  diferente da de destino (não só os commits recentes), de forma simples mas
  bem explicada e documentada.
- Não publicar commits, abrir PR ou mergear sem aprovação do dono do projeto;
  reescrever histórico de branch (rebase, apagar e recriar, force push) só
  com permissão prévia e específica.
- **A cada feature, atualizar a documentação no mesmo trabalho:**
  `docs/SCOPE.md` e/ou `README.md` devem refletir o estado atual do projeto
  naquele momento — funcionalidade nova entra na tabela "Implementado" do
  SCOPE (e sai do "A implementar"), decisão nova ou alterada é registrada, e
  rotas, variáveis de ambiente e exemplos novos aparecem no README/Postman
  quando aplicável. Feature sem documentação atualizada está incompleta.

## Verificação obrigatória antes de commitar

Rodar tudo, nesta ordem, e só commitar com tudo verde:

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
- **Inclusão explícita** (`coverage.include`): `config`, `domain`, `application`,
  `infrastructure`, `shared` e `infra/prisma`. Sem isso o Vitest mede só arquivos
  importados e gera falso positivo.
- **Exclusões**: `src/main.ts`, `src/app.module.ts`, `src/**/*.module.ts`,
  `src/**/*.dto.ts`, `src/generated/**`, `test/**`. **`*.entity.ts` não é
  excluído** — entidades com regras têm testes unitários.
- **Apresentação**: controllers/DTOs são cobertos por E2E de contrato; mappers de
  apresentação têm testes unitários.
- **e2e**: usa PostgreSQL real (`workscale_test`), sem mock de `PrismaService`;
  não compõe cobertura de código.
- **TDD**: teste unitário antes da implementação; e2e após estabilizar a rota.
- **`npm run test:cov`** deve passar no CI local antes de push.

## Estratégia de testes

- **Unitários (sem banco):** entidades, use cases, mappers, repositórios com
  Prisma mockado, `TenantContext`, `TenantSchema`, runner de migrations (com
  client `pg` fake) e `TenantPrismaService`.
- **E2E (PostgreSQL real):** usa `workscale_test` no mesmo container local,
  criado por `globalSetup`, migrado com `prisma migrate deploy` e limpo entre
  testes. Provisionamento cria schemas `tenant_%` reais, validados via
  `information_schema` e removidos no `beforeEach`/`afterAll`. Nunca usa mock
  de `PrismaService`; valida SQL, constraints, `P2002`, `P2025`, `uuid`,
  timestamps e contratos HTTP.
- Testes E2E rodam em série (`fileParallelism: false`) e o setup recusa rodar
  contra banco cujo nome não termine em `_test`.
- Não usar `prisma migrate reset` no E2E.
- Testcontainers fica como evolução futura caso o CI exija isolamento maior.
