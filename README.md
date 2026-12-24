# Work Scale Manager

API NestJS para gestão de escalas e jornadas de trabalho, voltada para empresas e RH.
O projeto nasce multi-tenant (schema por empresa) e tem como contexto a transição
legal da PEC 221/19 (fim da escala 6x1 e jornada de 44h para 40h).

## Status

- **Fase 1 (fundação):** concluída.
- **Fase 2 (schema + fundação multi-tenant):** concluída.
  - Pronto: schemas Prisma global/tenant com modelos do MVP e migrations,
    `PrismaService` global, `TenantContext` com `AsyncLocalStorage`,
    `TenantPrismaService` com cache LRU (máx. 10 clients por padrão, `$disconnect()` ao
    evictar e no shutdown), validação de env, logger centralizado, deploy com
    nginx/TLS, cobertura com `include` explícito, E2E com PostgreSQL real,
    módulo `companies` refatorado e provisionamento de tenant com ledger de
    migrations.
- **Fase 2.1 (auth + runtime multi-tenant):** concluída.
  - Pronto: login resolvendo o tenant (`POST /auth/login` com `companyId` +
    e-mail + senha), JWT com `companyId` e `role`, `JwtAuthGuard` + `RolesGuard`,
    `TenantInterceptor` populando o `TenantContext`, `@CurrentTenant`/`@Roles`,
    `TenantPrismaService` com consumidor (repositório de usuários do tenant),
    criação de usuário por ADMIN (`POST /auth/users`), `GET /auth/me`,
    proteção das rotas globais de empresas por chave de admin (`ADMIN_API_KEY`),
    seed do primeiro ADMIN (`npm run seed:admin`) e refresh token com rotação
    (`POST /auth/refresh`, `POST /auth/logout`).
  - Pronto também: departamentos e funcionários (CRUD por tenant, CPF validado, `GET /employees/me`).
  - Pendente: módulos de escalas.

O escopo completo e o contexto legal estão em [`docs/SCOPE.md`](docs/SCOPE.md).

## Stack

- Node.js 24 · TypeScript · ESM
- NestJS 12 · Prisma 7 · PostgreSQL
- JWT + RBAC · class-validator · Swagger · Vitest
- Docker Compose · nginx · Let's Encrypt

## Arquitetura

Clean Architecture por módulo:

```
src/modules/<modulo>/
├── domain/          # entidades, value objects, erros e portas de repositório
├── application/     # use cases (uma operação por arquivo) e commands
├── infrastructure/  # repositórios Prisma/pg e mappers Prisma <-> domínio
└── presentation/    # controllers, DTOs e mappers domínio -> resposta/erro HTTP
```

Direção das dependências: `presentation -> application -> domain` e
`infrastructure -> domain`. O `domain` não depende de framework, Prisma ou HTTP.
Use cases separados são o padrão para operações de negócio; `Service` fica
restrito a fachadas de leitura/CRUD sem regra própria.

## Como rodar localmente

```bash
cp .env.example .env
npm ci
npm run prisma:generate

# banco local
docker compose up -d postgres

# migrações do schema global
npm run prisma:migrate:global

# E2E: banco isolado no mesmo container (cria workscale_test automaticamente)
cp .env.test.example .env.test

# API com watch
npm run start:dev
```

A API sobe em `http://localhost:3500`. O Swagger fica em
`http://localhost:3500/api/docs`.

### Stack completa com Docker

```bash
docker compose up -d --build
```

Em desenvolvimento o nginx usa HTTP na porta 80 (`nginx/nginx.http.conf`);
a API fica em `http://localhost` e o Swagger em `http://localhost/api/docs`.

Para testar **HTTPS local com certificado autoassinado**, o **primeiro boot em
produção (bootstrap + Certbot)** e a **subida com TLS**, siga o passo a passo da
seção [Como subir a aplicação com Docker](docs/DEPLOY.md#6-como-subir-a-aplicação-com-docker)
em [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Endpoints atuais

| Método   | Rota                       | Descrição                                     |
| -------- | -------------------------- | --------------------------------------------- |
| `GET`    | `/health`                  | Health check                                  |
| `POST`   | `/auth/login`              | Login no tenant (retorna JWT + refresh token) |
| `POST`   | `/auth/refresh`            | Renova access + refresh token (rotação)       |
| `POST`   | `/auth/logout`             | Revoga o refresh token (JWT)                  |
| `GET`    | `/auth/me`                 | Usuário autenticado e tenant atual            |
| `POST`   | `/auth/users`              | Criar usuário no tenant (ADMIN)               |
| `GET`    | `/auth/users`              | Lista usuários do tenant (ADMIN/HR)           |
| `PATCH`  | `/auth/users/:id/block`    | Bloqueia usuário do tenant (ADMIN)            |
| `PATCH`  | `/auth/users/:id/unblock`  | Desbloqueia usuário do tenant (ADMIN)         |
| `DELETE` | `/auth/users/:id`          | Remove usuário do tenant (ADMIN)              |
| `PATCH`  | `/auth/me/password`        | Troca a própria senha (JWT)                   |
| `POST`/`GET` | `/departments`         | Criar/listar departamentos (ADMIN/HR, paginado) |
| `GET`/`PATCH` | `/departments/:id`    | Ver/renomear departamento (ADMIN/HR)          |
| `PATCH`  | `/departments/:id/deactivate` · `/reactivate` | Desativar/reativar departamento |
| `POST`/`GET` | `/employees`           | Criar/listar funcionários (ADMIN/HR, paginado) |
| `GET`    | `/employees/me`            | Próprio registro de funcionário (JWT)         |
| `GET`/`PATCH` | `/employees/:id`      | Ver/atualizar funcionário (ADMIN/HR)          |
| `PATCH`  | `/employees/:id/deactivate` · `/reactivate` | Desativar/reativar funcionário |
| `GET`    | `/companies`               | Lista empresas (chave de admin)               |
| `POST`   | `/companies`               | Cria empresa e provisiona o tenant            |
| `GET`    | `/companies/:id`           | Busca empresa por ID                          |
| `GET`    | `/companies/slug/:slug`    | Busca empresa por slug                        |
| `POST`   | `/companies/:id/provision` | Reprovisiona o tenant (idempotente)           |
| `PATCH`  | `/companies/:id`           | Atualiza empresa                              |
| `DELETE` | `/companies/:id`           | Remove empresa                                |

As rotas de `/companies` exigem o header `x-admin-key` com o valor de
`ADMIN_API_KEY` (admin global/operador). As rotas de tenant (`/auth/me`,
`/auth/users` e `/auth/logout`) exigem JWT (`Authorization: Bearer <token>`); criar usuário
exige `role: ADMIN`; listar usuários exige `ADMIN` ou `HR`. O JWT é
conferido contra o usuário atual do tenant a cada requisição: usuário
bloqueado ou deletado perde o acesso imediatamente.

`POST /auth/login` recebe `{ companyId, email, password }`: o `companyId` é
o UUID da empresa (devolvido ao criar a empresa) e resolve o tenant — o
usuário pertence a uma única empresa e suas credenciais ficam no schema
dela. O JWT emitido carrega `sub` (id do usuário), `companyId`, `email` e
`role`, e expira em `JWT_EXPIRES_IN` (padrão `1h`). O login devolve também
um refresh token (`refreshToken`, expira em `JWT_REFRESH_EXPIRES_IN`,
padrão `7d`): `POST /auth/refresh` recebe `{ companyId, refreshToken }` e
devolve um novo par access + refresh, invalidando o refresh anterior
(rotação); `POST /auth/logout` (JWT) revoga o refresh token informado. O
refresh token é armazenado no schema do tenant apenas como hash SHA-256,
nunca em texto claro — ver `docs/SCOPE.md` §4.5. Login e refresh têm rate
limit por IP (`AUTH_LOGIN_RATE_LIMIT`, padrão 10/min, e
`AUTH_REFRESH_RATE_LIMIT`, padrão 30/min, janela de
`AUTH_RATE_LIMIT_TTL_SECONDS`, padrão 60s; exceder responde 429). Reusar um
refresh token já revogado revoga todas as sessões do usuário. Empresa
inexistente ou não `ACTIVE` responde o mesmo 401 genérico de credenciais
inválidas. Senhas novas (criar usuário, trocar a própria senha e seed do
ADMIN) seguem política forte: mínimo de 8 caracteres, máximo de 72 bytes e
obrigatoriedade de letra minúscula, maiúscula, número e caractere especial.

O primeiro ADMIN de um tenant é criado com o script de seed, sem subir a
API (a criação de usuário pela rota exige um ADMIN já autenticado):

```bash
npm run seed:admin -- --company-id <uuid-da-empresa> --email admin@empresa.com --password <senha>
```

Se o e-mail já existir naquele tenant, o script informa e não cria
duplicado nem altera o usuário existente. A senha nunca é logada.

`POST /companies` executa o provisionamento síncrono: cria a empresa como
`PENDING`, cria o schema `tenant_<uuid_sem_hifens>`, aplica as migrations do
tenant e responde `ACTIVE`. Em falha, a empresa fica `FAILED` e a resposta é
`503`; o retry pode ser feito por `POST /companies/:id/provision`. O
reprovisionamento também aplica migrations novas a tenants já `ACTIVE`
(sem alterar o `provisionedAt` original). Na subida da API, os tenants
`ACTIVE` são reprovisionados automaticamente em segundo plano, sem bloquear
a subida da API (só migrations pendentes, com log por empresa; falha em uma
empresa não derruba a API nem bloqueia as demais, e a limpeza de refresh
tokens aguarda o reprovisionamento terminar) — desligável com
`AUTO_REPROVISION_ON_BOOT=false`. Cada tenant tem
pool de conexões próprio limitado por `TENANT_POOL_MAX` (padrão 5), e o
cache de clients de tenant é limitado por `TENANT_CLIENT_CACHE_MAX` (padrão
10): o teto de conexões de tenants é o produto dos dois (padrão 50), que
somado ao pool global precisa ficar abaixo do `max_connections` do Postgres
(padrão 100). Refresh
tokens expirados ou revogados há mais de `REFRESH_TOKEN_RETENTION_DAYS`
(padrão 30) são apagados periodicamente
(`REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS`, padrão 24; `0` desliga). Toda rota
é validada por um `ValidationPipe` global com `whitelist`, que descarta
campos fora do DTO. No Swagger (`/api/docs`), o botão Authorize aceita o
JWT e a chave `x-admin-key` das rotas de companies.

## Scripts

```bash
npm run start:dev
npm run build
npm run start:prod
npm run lint
npm run type-check
npm run format
npm run test
npm run test:e2e
npm run test:cov
npm run prisma:generate
npm run prisma:migrate:global
npm run prisma:migrate:tenant
```

### Testes

- Unitários: sem banco, cobrindo `domain`, `application`, `infrastructure`,
  `shared` e `infra/prisma`.
- E2E: PostgreSQL real no banco `workscale_test`, criado por
  `test/setup/global-setup.ts`, migrado com `prisma migrate deploy` e limpo entre
  testes. O setup recusa rodar contra banco cujo nome não termine em `_test`.
- `.env.test` é local/gitignored; use `.env.test.example` como template.

## Documentação

- [`docs/SCOPE.md`](docs/SCOPE.md) — especificação do sistema: implementado, a implementar e decisões de arquitetura.
- [`docs/DEPLOY.md`](docs/DEPLOY.md) — deploy, TLS, nginx e certificados.
- [`AGENTS.md`](AGENTS.md) — regras de trabalho, comandos e convenções para colaboradores e agentes.
- [`docs/postman/WorkScaleManager.postman_collection.json`](docs/postman/WorkScaleManager.postman_collection.json) — coleção Postman (Health e Companies, fluxo principal e casos de erro), com ambiente em [`docs/postman/WorkScaleManager.postman_environment.json`](docs/postman/WorkScaleManager.postman_environment.json).
