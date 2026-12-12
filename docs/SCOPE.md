# SCOPE — Work Scale Manager

Documento de escopo e decisões de arquitetura. Fonte da verdade para o desenvolvimento
do MVP. Atualizar sempre que houver mudança de decisão.

---

## 1. Contexto e motivação

A PEC 221/19 altera o artigo 7º da Constituição para:

- Reduzir a jornada de **44h para 40h semanais** (transição: 42h em até 60 dias, 40h em 14 meses).
- Garantir **dois dias de repouso semanal remunerado**, preferencialmente consecutivos e um aos domingos.
- Encerrar a **escala 6x1** (implantação das duas folgas em até 60 dias após promulgação).
- Manter os salários atuais (redução sem perda salarial).
- Excetuar quem tem jornada ≤ 40h e empregados de nível superior com remuneração ≥ ~R$ 21,1 mil.

**Status:** aprovada em dois turnos na Câmara (27/05/2026); segue para o Senado.

**Problema:** empresas e RH precisam reorganizar escalas e jornadas de forma
consistente, auditável e em conformidade com a transição legal.

---

## 2. Objetivo da aplicação

API backend para gestão de escalas e jornadas de trabalho, com foco em:

- Modelar escalas de forma **genérica e configurável** (6x1, 5x2, turnos, noturno etc.).
- Gerar escalas mensais a partir de modelos.
- Gerenciar pedidos de troca de turno entre funcionários com aprovação do RH.
- Ser **multi-tenant** desde o início, para servir múltiplas empresas de forma isolada.

**Público-alvo:** empresas / RH (B2B).

---

## 3. Decisões arquiteturais

| Área           | Decisão                                                          |
| -------------- | ---------------------------------------------------------------- |
| Runtime        | Node.js v24                                                      |
| Framework      | NestJS (ESM — `"type": "module"`)                                |
| Banco de dados | PostgreSQL                                                       |
| ORM            | Prisma 7 (driver adapter `@prisma/adapter-pg` + `pg`)            |
| Multi-tenant   | **Schema por tenant** (`tenant_` + UUID sem hífens)              |
| Acesso a dados | Client Prisma por tenant (opção `schema` do adapter)             |
| Autenticação   | JWT + RBAC (admin, rh, funcionário)                              |
| Validação      | `class-validator` + `class-transformer`                          |
| Documentação   | Swagger (`@nestjs/swagger`)                                      |
| Arquitetura    | Clean Architecture (domain / application / infra / presentation) |
| Testes         | Vitest (TDD)                                                     |
| Frontend       | Fora do escopo (apenas API)                                      |

### 3.1 Multi-tenant: schema por UUID

- O schema `public` (global) guarda `companies` com `id` (UUID), `name`, `slug`,
  `status` e `provisionedAt`.
- Cada empresa tem seu próprio schema **`tenant_<uuid_sem_hifens>`**, por exemplo
  `tenant_c03843c51913429f9c46574ecf64737f` (39 caracteres).
- O UUID é validado de forma estrita e normalizado (lowercase, sem hífens) por uma
  única função (`TenantSchema`); nenhuma string arbitrária vira nome de schema.
- Consistência e segurança não dependem de `slug` como identificador de schema.
- Motivos para UUID em vez de slug:
  1. **Segurança:** o nome do schema é derivado de um UUID validado, eliminando
     risco de SQL injection; slug exigiria sanitização rigorosa.
  2. **Imune a rename** de empresa.
  3. **Sem quoting obrigatório:** sem hífens, o identificador é válido em SQL cru
     (`tenant_...`) e permanece abaixo do limite de 63 caracteres do Postgres.
  4. Legibilidade fica na tabela `public.companies` (`name` + `slug`).
- `slug` existe apenas para futuras URLs amigáveis, **nunca** como nome de schema.

#### Runtime: client Prisma por tenant

O Prisma Client conecta-se a **um** schema por instância. Com o Prisma 7, a
seleção de schema é feita pela opção `schema` do driver adapter:

```ts
new PrismaPg(
  { connectionString: env.DATABASE_URL },
  { schema: 'tenant_<uuid_sem_hifens>' },
);
new PrismaClient({ adapter });
```

- Um `TenantPrismaService` (`src/infra/prisma/tenant-prisma.service.ts`,
  registrado e exportado no `PrismaModule`) resolve o client por tenant: o
  getter `client` lê o `companyId` do `TenantContext` e deriva o schema com
  `TenantSchema`. Sem contexto ativo ele lança erro; UUID inválido é rejeitado
  antes de criar qualquer client.
- Clients ficam em um **cache LRU** (chave = `tenant_<uuid_sem_hifens>`,
  máximo de 100 clients — `MAX_TENANT_PRISMA_CLIENTS`); ao evictar, chama
  `$disconnect()` para liberar o pool. No shutdown do módulo
  (`onModuleDestroy`) o cache é limpo e os disconnects pendentes são
  aguardados.
- Chave sempre derivada de UUID validado, nunca de string crua.

#### Fluxo de resolução de tenant

```
Request
  -> TenantInterceptor (extrai companyId do JWT)
  -> TenantContext (AsyncLocalStorage) grava companyId
  -> TenantPrismaService deriva tenant_<uuid_sem_hifens> e resolve o client do cache
  -> Queries rodam no schema correto
```

> Status atual: `TenantContext` existe como primitiva e guarda `companyId`.
> `TenantSchema`, o runner de migrations, o provisionamento de empresas e o
> `TenantPrismaService` já existem. O `TenantPrismaService` tem consumidor
> desde a Fase 2.1: o repositório de usuários do tenant (`PrismaUserRepository`)
> e o `TenantInterceptor`, que popula o `TenantContext` com o `companyId` do
> JWT validado.

#### Criação de nova empresa (provisionamento)

O provisionamento é uma operação da aplicação, executada de forma síncrona no
MVP, com rastreabilidade na própria empresa:

1. Valida a entrada e cria `public.companies` com `status = PENDING`.
2. Deriva o schema via `TenantSchema.fromCompanyId(uuid)`.
3. Adquire lock consultivo por schema
   (`pg_advisory_xact_lock(hashtextextended(schema, 0))`).
4. Abre uma conexão `pg` dedicada e inicia uma transação.
5. Executa `CREATE SCHEMA tenant_<uuid_sem_hifens>`.
6. Executa `SET LOCAL search_path TO tenant_<uuid_sem_hifens>, pg_catalog`.
7. Lê `prisma/tenant/migrations/**/migration.sql` em ordem lexicográfica.
8. Consulta o ledger `_tenant_migrations` no schema do tenant e aplica somente
   as migrações pendentes; valida o checksum das já aplicadas.
9. Executa cada arquivo e registra nome, checksum e data no ledger.
10. `COMMIT`, marca `status = ACTIVE` e grava `provisionedAt`.
11. Em falha: `ROLLBACK`, marca `status = FAILED`, grava
    `provisioningError` e permite retry administrativo via
    `POST /companies/:id/provision`.

**Atomicidade e rollback:** o PostgreSQL permite DDL transacional. O schema
inteiro (criação + migrations de um tenant novo) roda em **uma única transação**;
falha não deixa schema parcial. Migrations que não podem rodar em transação
(`CREATE INDEX CONCURRENTLY`, `VACUUM`, `CREATE DATABASE`, `BEGIN`/`COMMIT`
explícitos) são proibidas e o runner deve falhar antes de executar.

**Ledger:** `_tenant_migrations` guarda `migration_name`, `checksum` (SHA-256),
`applied_at` e `execution_ms`. O mesmo runner provisiona tenants novos e aplica
migrations pendentes em tenants existentes. Checksum divergente aborta a
operação. `prisma migrate dev --create-only` é usado apenas para gerar os
arquivos SQL; a aplicação em produção é feita pelo runner.

**Retry:** empresa `PENDING` com schema já criado e ledger consistente pode ser
marcada `ACTIVE`; ledger ausente/inconsistente falha com diagnóstico. Empresa
`FAILED` pode ser reprovisionada ou removida por um fluxo administrativo.
`POST /companies/:id/provision` também roda o runner em empresa já `ACTIVE`:
como o runner é idempotente (ledger), ele só aplica as migrations pendentes —
é assim que uma migration nova chega a tenants já provisionados, sem alterar
o `provisionedAt` original.

**Ordem obrigatória:** o runner só foi implementado depois que existiu a primeira
migration real do tenant. Provisionar contra `prisma/tenant/migrations` vazio
criaria um schema vazio e daria falsa sensação de sucesso; o runner rejeita
diretório vazio.

No MVP (1 tenant) a infra completa já existe; escalar é apenas criar novos schemas.
Remover um tenant (drop do schema) é irreversível e fica fora do MVP.

### 3.2 Prisma: dois schemas

Há dois arquivos de schema, cada um com seu client gerado e suas migrações:

```
prisma/
├── global/
│   ├── schema.prisma        # Company (schema public)
│   └── migrations/
└── tenant/
    ├── schema.prisma        # User, Department, Employee, WorkSchedule, Shift, ShiftSwap
    └── migrations/
prisma7.config.ts            # config GLOBAL
prisma7.tenant.config.ts     # config TENANT (usado só p/ gerar migrações em dev)
```

- Config global: `datasource.url = DATABASE_URL` (schema `public`).
- Config tenant: `datasource.url` montada com `new URL(DATABASE_URL)` +
  `searchParams.set('schema', TENANT_MIGRATION_SCHEMA)` (nunca concatenar `?schema=`
  diretamente). Usada apenas para gerar as migrações; em produção o
  provisionamento aplica os SQL.
- Clients gerados em `src/generated/prisma-global` e `src/generated/prisma-tenant`
  (diretório `generated/` está no `.gitignore`; as migrações são versionadas).

Scripts npm:

```json
"prisma:generate": "prisma generate --config prisma7.config.ts && prisma generate --config prisma7.tenant.config.ts",
"prisma:migrate:global": "prisma migrate dev --config prisma7.config.ts",
"prisma:migrate:tenant": "prisma migrate dev --config prisma7.tenant.config.ts"
```

### 3.3 Estrutura de pastas (Clean Architecture)

```
src/
├── main.ts
├── app.module.ts
├── config/                      # env validation, app config
├── generated/                   # clients Prisma gerados (gitignored)
│   ├── prisma-global/
│   └── prisma-tenant/
├── shared/
│   ├── common/
│   ├── decorators/              # @CurrentTenant, @Roles
│   ├── filters/                 # exception filters
│   ├── guards/                  # JwtAuthGuard, RolesGuard
│   ├── interceptors/            # TenantInterceptor
│   └── tenant/                  # TenantContext (AsyncLocalStorage)
├── modules/
│   ├── auth/
│   ├── companies/
│   ├── employees/
│   ├── departments/
│   ├── work-schedules/
│   ├── shifts/
│   └── shift-swaps/
└── infra/
    └── prisma/                  # PrismaService (global) + TenantPrismaService (LRU)
```

Cada módulo:

```
modules/<modulo>/
├── domain/                  # entidades, value objects, erros, portas de repositório
├── application/
│   ├── use-cases/           # uma operação de negócio por arquivo
│   ├── commands/            # entrada da aplicação, sem decorators de HTTP
│   └── dtos/                # apenas se necessário; não duplicar DTO HTTP
├── infrastructure/
│   ├── mappers/             # Prisma <-> domínio
│   └── repositories/        # implementações Prisma/pg
└── presentation/
    ├── controllers/         # contrato HTTP
    ├── dtos/                # class-validator + Swagger
    └── mappers/             # domínio -> resposta, erro -> exceção HTTP
```

Regra de dependência: `presentation -> application -> domain` e
`infrastructure -> domain`. O `domain` não depende de framework, Prisma ou HTTP.

### 3.4 Convenções de camadas

| Conceito                   | Quando usar                                                            | Pode conter                                                          |
| -------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **UseCase**                | Operação de negócio, principalmente escrita, transação ou orquestração | Um método público `execute`, regras de aplicação, chamadas a portas  |
| **Application Service**    | Apenas fachada coesa de leitura/CRUD sem regra própria                 | Delegação simples; nunca invariantes de domínio                      |
| **Domain Service**         | Regra que envolve mais de uma entidade/agregado                        | Regra pura, sem I/O e sem framework                                  |
| **Infrastructure Service** | Adaptador técnico                                                      | Prisma, `pg`, cache, JWT, bcrypt                                     |
| **Presentation**           | Contrato HTTP                                                          | Validação de entrada, status code, serialização e mapeamento de erro |

- **Regras de domínio:** invariantes e normalização ficam na entidade/value
  object (ex.: nome obrigatório, slug `kebab-case`). Não dependem de DTO.
- **Regras de aplicação:** existência, autorização, transações, unicidade
  orquestrada e provisionamento ficam nos use cases.
- **Regras de infraestrutura:** constraints do banco e tradução de erros do
  Prisma (`P2002`, `P2025`) ficam no repositório.
- **Regras de apresentação:** formato do payload, validação de borda, status
  HTTP e formato de resposta ficam em `presentation`.
- **Mappers:** Prisma <-> domínio em `infrastructure/mappers`; domínio -> DTO de
  resposta e erro de domínio -> exceção HTTP em `presentation/mappers`. O domínio
  e a aplicação nunca importam tipos gerados pelo Prisma.
- **DTOs:** não duplicar o mesmo DTO em `application` e `presentation`. O DTO de
  apresentação valida a borda e é convertido em command da aplicação.
- **`companies`:** usar `CreateCompanyUseCase`, `UpdateCompanyUseCase`,
  `DeleteCompanyUseCase` e use cases de leitura; não manter `CompanyService`
  como fonte paralela de regra.

### 3.5 Autenticação e autorização (Fase 2.1)

#### Login resolve o tenant pelo `companyId`

`POST /auth/login` recebe `{ companyId, email, password }`. O `companyId` é
o UUID da empresa, devolvido ao criar a empresa; ele é validado por
`TenantSchema` e usado para abrir o `TenantContext` e buscar o usuário no
schema daquele tenant. Não foi usado o `slug` para resolver o tenant: o slug
é só um identificador amigável e poderia mudar, enquanto o UUID é estável e
já é a chave do schema. Buscar o usuário em todos os tenants a partir só do
e-mail foi descartado: exigiria varrer schemas e vazaria se o e-mail existia
em outra empresa.

As rotas públicas de auth (`POST /auth/login` e `POST /auth/refresh`)
populam o `TenantContext` a partir do `companyId` do corpo da requisição,
pois não há JWT para resolver o tenant — os use cases de login e refresh
executam dentro de `TenantContext.run({ companyId })`. As rotas autenticadas
de tenant populam o contexto no `TenantInterceptor`, a partir do JWT já
validado; os use cases dessas rotas também executam dentro de
`TenantContext.run` com o mesmo `companyId`, como defesa em profundidade.

#### JWT

- Payload: `sub` (id do usuário), `companyId`, `email` e `role`
  (`ADMIN`/`HR`/`EMPLOYEE`, enum `Role` do schema tenant).
- Assinatura: `JWT_SECRET` (mín. 32 caracteres, obrigatório).
- Expiração: `JWT_EXPIRES_IN` (padrão `1h`, formato `15m`/`1h`/`7d`).
- Senhas: `bcrypt` (10 rounds). Política de senha forte ao criar usuário,
  trocar a própria senha e no seed do ADMIN: mínimo de 8 caracteres, máximo
  de 72 bytes (limite do bcrypt, medido em bytes UTF-8) e obrigatoriedade de
  letra minúscula, maiúscula, número e caractere especial; cada regra
  violada é informada na resposta 400. A comparação usa o mesmo erro genérico para
  e-mail desconhecido e senha errada, para não revelar se o e-mail existe.
  E-mail desconhecido (e empresa inexistente ou não `ACTIVE`) ainda paga uma
  comparação bcrypt contra um hash dummy de mesmo custo, para o tempo de
  resposta não revelar o motivo da rejeição. Empresa inexistente, `PENDING`
  ou `FAILED` responde o mesmo 401 genérico, sem tocar o schema do tenant.
- Rate limit por IP em `POST /auth/login` e `POST /auth/refresh`
  (`@nestjs/throttler`, throttlers nomeados `login`/`refresh` aplicados só
  nessas rotas): padrões 10/min e 30/min, janela configurável; exceder
  responde 429. As demais rotas não são limitadas.

#### Refresh token

O login devolve, além do access token, um refresh token opaco (32 bytes
aleatórios em base64url) com expiração longa (`JWT_REFRESH_EXPIRES_IN`,
padrão `7d`, mesmo formato de duração do access token). Só o hash SHA-256
do token é guardado no banco do tenant (modelo `RefreshToken`: `tokenHash`
unique, `userId`, `expiresAt`, `revokedAt?`); o texto claro nunca é
persistido nem logado. O acesso é renovado por `POST /auth/refresh`
(público, recebe `{ companyId, refreshToken }`): o token apresentado é
hasheado e buscado no tenant; se válido, ele é revogado e um novo par
access + refresh é emitido (**rotação a cada uso** — o refresh anterior
deixa de valer, mesmo que ainda não tenha expirado). Token desconhecido,
expirado ou revogado responde 401. `POST /auth/logout` (JWT) revoga o
refresh token informado; é idempotente (token inexistente, de outro usuário
ou já revogado não gera erro). O logout revoga só o refresh token: o access
token continua válido até expirar (é curto, padrão `1h`). A rotação é
atômica: revogar o token atual (só se ainda não revogado) e criar o
substituto acontecem na mesma transação; dois refresh concorrentes com o
mesmo token não geram duas sessões. Apresentar um token já revogado é
tratado como reuso e revoga **todas** as sessões do usuário. Tokens
expirados ou revogados há mais de `REFRESH_TOKEN_RETENTION_DAYS` (padrão
30 dias) são apagados por uma limpeza periódica por tenant `ACTIVE`
(intervalo `REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS`, padrão 24h, `0` desliga;
roda também na subida, sem bloquear o boot, e falha em um tenant não afeta
os demais).

#### Bloqueio de usuário

`PATCH /auth/users/:id/block` e `PATCH /auth/users/:id/unblock` (só `ADMIN`)
alternam `User.isActive`; bloquear é idempotente, revoga todos os refresh
tokens do usuário e o ADMIN não pode bloquear a si mesmo. Usuário bloqueado
não faz login (401 genérico, sem revelar o bloqueio) nem renova o refresh.
`DELETE /auth/users/:id` (só `ADMIN`) remove o usuário e, em cascata, seus
refresh tokens; o ADMIN não pode remover a si mesmo e usuário inexistente
responde 404. `PATCH /auth/me/password` (qualquer papel autenticado) exige a
senha atual, impõe a política de senha forte à nova e revoga todos os refresh
tokens do usuário, forçando novo login nos outros dispositivos.

#### Guards, interceptor e decorators

- `JwtAuthGuard` (`shared/guards`, `AuthGuard('jwt')` + `JwtStrategy`):
  valida o Bearer token, consulta o usuário no tenant e coloca
  `{ userId, companyId, email, role }` atuais do banco em `request.user`.
  Sem token, com token inválido/expirado, ou usuário bloqueado/deletado: 401.
  Assim, bloqueio e deleção revogam o access token imediatamente, sem
  esperar ele expirar.
- `RolesGuard` (`shared/guards`, `@Roles('ADMIN', ...)`): lê os papéis
  exigidos via `Reflector`; sem papéis declarados, libera; sem usuário
  autenticado: 401; com papel insuficiente: 403.
- `TenantInterceptor` (`shared/interceptors`): lê o `companyId` de
  `request.user`, valida o UUID com `TenantSchema` e executa o handler dentro
  de `TenantContext.run`. Sem `companyId` ou com UUID inválido: 401. A
  inscrição do handler acontece dentro do `run`, para o contexto sobreviver
  à assinatura do Observable.
- `@CurrentTenant()` devolve o `companyId` do usuário autenticado (com
  fallback para o `TenantContext`); `@CurrentUser()` devolve o usuário
  autenticado; `@Roles(...)` declara os papéis exigidos na rota.

#### Proteção das rotas

| Rota                            | Proteção                                                |
| ------------------------------- | ------------------------------------------------------- |
| `GET /health`                   | Pública                                                 |
| `POST /auth/login`              | Pública + rate limit por IP                             |
| `POST /auth/refresh`            | Pública + rate limit por IP                             |
| `POST /auth/logout`             | JWT + `TenantInterceptor`                               |
| `GET /auth/me`                  | JWT + `TenantInterceptor`                               |
| `POST /auth/users`              | JWT + `RolesGuard` (`ADMIN`) + `TenantInterceptor`      |
| `GET /auth/users`               | JWT + `RolesGuard` (`ADMIN`/`HR`) + `TenantInterceptor` |
| `PATCH /auth/users/:id/block`   | JWT + `RolesGuard` (`ADMIN`) + `TenantInterceptor`      |
| `PATCH /auth/users/:id/unblock` | JWT + `RolesGuard` (`ADMIN`) + `TenantInterceptor`      |
| `DELETE /auth/users/:id`        | JWT + `RolesGuard` (`ADMIN`) + `TenantInterceptor`      |
| `PATCH /auth/me/password`       | JWT + `TenantInterceptor` (qualquer papel)              |
| `/companies` (todas)            | Chave de admin global (`x-admin-key` = `ADMIN_API_KEY`) |

O admin global não é um usuário de tenant: é o operador da plataforma,
autenticado por uma chave compartilhada (`ADMIN_API_KEY`, mín. 16
caracteres, obrigatória). Tokens JWT de tenant nunca acessam `/companies`,
e a chave de admin nunca acessa rotas de tenant. Essa separação existe
porque não há tabela global de usuários — criar uma só para o operador
seria escopo além do MVP.

Decisões intencionais de autenticação:

- `AdminApiKeyGuard` responde **403** (não 401) para chave de admin ausente
  ou inválida, sem revelar a existência da rota administrativa nem
  distinguir chave ausente de chave errada.
- O logout exige access token válido (`POST /auth/logout` com JWT): com o
  access expirado não é possível revogar o refresh por essa rota. Isso é
  aceitável porque o refresh expira sozinho (`JWT_REFRESH_EXPIRES_IN`,
  padrão `7d`) e bloqueio de usuário ou troca de senha revogam todos os
  refresh tokens imediatamente.

#### Bootstrap do primeiro ADMIN (seed)

`POST /auth/users` exige um ADMIN já autenticado, então o primeiro ADMIN de
um tenant é criado pelo script de seed, sem subir a API e sem rota pública
de criação de usuário (para não abrir brecha de criação de ADMIN por
qualquer um):

```bash
npm run seed:admin -- --company-id <uuid-da-empresa> --email admin@empresa.com --password <senha>
```

O script resolve o schema do tenant por `TenantSchema`/`TenantPrismaService`
e cria o usuário com role `ADMIN` e senha com `bcrypt`, via
`SeedAdminUseCase`. É idempotente: se o e-mail já existir naquele tenant,
informa que o admin já existe e não cria duplicado nem altera o usuário
existente. A senha é recebida por argumento CLI e nunca é logada.

---

## 4. Escopo do MVP

### 4.1 Dentro do MVP

- **Cadastro base:** Company, Employee, Department, WorkSchedule (modelos configuráveis).
- **Geração de escalas:** gerar escala mensal a partir de um modelo.
- **Pedido de troca de turno:** funcionário solicita, RH aprova/reprova.

### 4.2 Fora do MVP (roadmap)

- Relatórios / compliance legal.
- Cálculo de horas extras, adicional noturno, DSR.
- Ponto eletrônico integrado.
- Frontend / portal do funcionário.

### 4.3 Modelo de dados inicial

**Global (`public`):**

- `Company` — `id` (uuid), `name`, `slug` (unique), `status`
  (`PENDING`/`ACTIVE`/`FAILED`), `provisionedAt?`, `provisioningError?`,
  `createdAt`, `updatedAt`. `status` existe para rastrear provisionamento e
  permitir retry seguro; `provisioningError` guarda o diagnóstico da última
  falha e é limpo no sucesso.

**Por tenant (`tenant_` + UUID sem hífens):**

- `User` — `email` (unique), `passwordHash`, `role` (ADMIN/HR/EMPLOYEE), `isActive` (bloqueio de acesso),
  `employeeId?` (relação 1:1 opcional com Employee). Credenciais ficam dentro do
  tenant: um usuário pertence a uma única empresa.
- `RefreshToken` — `tokenHash` (unique, SHA-256 do token opaco), `userId`,
  `expiresAt`, `revokedAt?`. Guarda só o hash; o texto claro nunca é
  persistido. Apagado em cascata com o usuário.
- `Department` — `name`.
- `Employee` — `name`, `email` (unique), `document` (unique), `hireDate`,
  `departmentId`.
- `WorkSchedule` — `name`, `weeklyHours`, `active`.
- `Shift` — `employeeId`, `workScheduleId?`, `date`, `startTime`, `endTime`
  (`HH:mm` em `VARCHAR(5)`), `status` (SCHEDULED/COMPLETED/ABSENT/CANCELLED).
- `ShiftSwap` — `shiftId`, `requesterId`, `targetId`, `status`
  (PENDING/APPROVED/REJECTED/CANCELLED).

Enums (por tenant): `Role`, `ShiftStatus`, `SwapStatus`.

---

## 5. Infraestrutura

### 5.1 Local

- **PostgreSQL via Docker** (`docker-compose.yml`).
- **App roda no host** (`npm run start:dev`), conectando ao container.
- Variável `DATABASE_URL` aponta para `localhost:5432`.

### 5.2 Produção

- Banco em **serviço separado** (RDS, Neon, Cloud SQL, VM dedicada).
- App em container/instância própria.
- Separar app e banco é feito via configuração (`DATABASE_URL` por ambiente).

### 5.3 Dockerfile

- Multi-stage build (`builder` -> `production`).
- Base `node:24-alpine`.
- `npm ci --omit=dev` no estágio final.
- Executar como usuário non-root.
- Copiar `dist` e **`prisma/tenant/migrations`** para o estágio de produção
  (o provisionamento lê esses SQL em runtime).
- O client Prisma é gerado em `src/generated` e compilado para `dist/generated`.

### 5.4 Variáveis de ambiente

- `PORT` — porta da aplicação.
- `DATABASE_URL` — conexão do Postgres.
- `JWT_SECRET` — segredo de assinatura do JWT (mín. 32 caracteres, obrigatório).
- `JWT_EXPIRES_IN` — tempo de vida do token (padrão `1h`, ex.: `15m`, `1h`, `7d`).
- `JWT_REFRESH_EXPIRES_IN` — tempo de vida do refresh token (padrão `7d`,
  mesmo formato de `JWT_EXPIRES_IN`).
- `ADMIN_API_KEY` — chave do admin global, enviada no header `x-admin-key`
  nas rotas `/companies` (mín. 16 caracteres, obrigatória).
- `AUTH_LOGIN_RATE_LIMIT` / `AUTH_REFRESH_RATE_LIMIT` /
  `AUTH_RATE_LIMIT_TTL_SECONDS` — rate limit por IP de login e refresh
  (padrões 10, 30 e 60s).
- `AUTO_REPROVISION_ON_BOOT` — reprovisionar tenants `ACTIVE` na subida da
  API (padrão `true`).
- `TENANT_POOL_MAX` — máximo de conexões por pool de tenant (padrão 5,
  faixa 1–20).
- `REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS` /
  `REFRESH_TOKEN_RETENTION_DAYS` — limpeza periódica de refresh tokens
  antigos (padrões 24h e 30 dias; intervalo `0` desliga).
- `TENANT_MIGRATION_SCHEMA` — schema alvo ao gerar migrações de tenant em dev
  (ex.: `tenant_dev`).
- `TEST_DATABASE_URL` — banco isolado de E2E (`workscale_test`) no mesmo
  container Postgres local. O setup valida que o nome termina em `_test` e
  recusa usar o banco de desenvolvimento. `.env.test` é local/gitignored;
  `.env.test.example` é versionado.

---

## 6. Boas práticas

- **TDD:** escrever teste antes da implementação. Testes unitários espelham `src/`.
- **POO:** entidades ricas no domain, sem dependência de framework.
- **Cybersecurity:**
  - JWT com expiração e refresh.
  - Senhas com bcrypt.
  - RBAC por guard.
  - Validação/sanitização de toda entrada (`ValidationPipe` global com
    `whitelist` + `transform`, no bootstrap e no setup E2E).
  - Nome de schema sempre derivado de UUID validado.
  - Segredos nunca commitados (`.env` no `.gitignore`).
- **Cobertura de testes:**
  - Thresholds mínimos: statements 90%, branches 85%, functions 90%, lines 90%.
  - `coverage.include` explícito em `vitest.config.ts` para `config`, `domain`,
    `application`, `infrastructure`, `shared` e `infra/prisma`. Sem `include`, o
    Vitest mede apenas arquivos importados e produz falso positivo.
  - `**/*.entity.ts` **não é excluído**: entidades com regras são testadas
    unitariamente. Exclusões: entrypoints/wiring (`main.ts`, `app.module.ts`,
    `**/*.module.ts`), DTOs, `src/generated/**` e `test/**`.
  - Controllers e DTOs de apresentação são cobertos por E2E de contrato; mappers
    de apresentação são testados unitariamente.
  - `npm run test:cov` é obrigatório antes de push.

- **Estratégia de testes:**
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

---

## 7. Entregáveis

### Fase 1 (Fundação) — concluída

1. `docker-compose.yml` (Postgres).
2. Dependências base instaladas (`@nestjs/config`, `@prisma/client`, `prisma`,
   `@nestjs/swagger`, `class-validator`, `class-transformer`, `@nestjs/jwt`,
   `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt`).
3. `Dockerfile` multi-stage (corrigido para o Prisma 7).
4. `.env.example` atualizado.
5. `AGENTS.md`, `CLAUDE.md`, `docs/SCOPE.md`.
6. `@nestjs/mau` removido.

### Fase 2 (Schema + Fundação multi-tenant) — concluída

1. ✅ `@prisma/adapter-pg` + `pg`.
2. ✅ `prisma/global/schema.prisma` + `prisma7.config.ts`.
3. ✅ `prisma/tenant/schema.prisma` + `prisma7.tenant.config.ts` com modelos do
   MVP e primeira migration.
4. ✅ Scripts npm de generate/migrate.
5. ✅ `config/env.validation.ts` + validação no `ConfigModule`.
6. ✅ `PrismaModule` / `PrismaService` (global).
7. ✅ `TenantContext` (AsyncLocalStorage) implementado + testes unitários (4).
8. ✅ Testes de Companies para create/findAll/findById/findBySlug/update/delete,
   validação, conflitos, 404/400/409/503 (E2E com banco real a partir do P0).
9. ✅ Thresholds de cobertura configurados (90/85/90/90) e `coverage.include`
   explícito; cobertura real acima dos thresholds.
10. ✅ Refatoração de Companies: entidade rica, use cases separados, mappers
    Prisma↔domínio e apresentação, slug `kebab-case`, update vazio rejeitado e
    testes de entidade/use cases/repositório/mappers.
11. ✅ Modelos + primeira migration do schema tenant.
12. ✅ `TenantSchema` + runner de migrações (via `pg`) com ledger, transação,
    lock, checksum, rollback e status da empresa.
13. ✅ `ProvisionCompanyUseCase` em TDD, com testes unitários e E2E com banco
    real.
14. ✅ Ajustes: Dockerfile (gera os dois clients e copia migrações), ESLint no
    lugar do oxlint, `TENANT_MIGRATION_SCHEMA` no `.env`, nginx dev/prod e
    bootstrap de TLS.
15. ✅ `TenantPrismaService` com cache LRU (máx. 100 clients), `$disconnect()`
    ao evictar e no shutdown, registrado/exportado no `PrismaModule`, com
    testes unitários (contexto ausente, UUID inválido, reuso por tenant,
    evicção LRU e destroy). Ainda sem consumidor: depende do
    `TenantInterceptor` (Fase 2.1) para popular o `TenantContext`.

### Fase 2.1 — Auth + runtime multi-tenant

1. ✅ Auth JWT/RBAC + `User` dentro do tenant + login resolvendo o tenant
   (`POST /auth/login` com `companyId` + e-mail + senha; JWT com `companyId`
   e `role`; senha com `bcrypt`).
2. ✅ `TenantInterceptor` populando `TenantContext` com `companyId`.
3. ✅ Proteção dos endpoints globais (chave de admin em `/companies`) e de
   tenant (JWT + `RolesGuard` em `/auth/users`, JWT em `/auth/me`).
4. ✅ `TenantPrismaService` com consumidor (`PrismaUserRepository`).
5. ✅ Bootstrap do primeiro ADMIN do tenant (seed `npm run seed:admin`,
   idempotente, sem subir a API).
6. ✅ Refresh token (hash SHA-256 no tenant, rotação a cada uso, revogação
   no logout; `POST /auth/refresh` e `POST /auth/logout`).

---

## 8. Ordem de execução

Ordem revisada para evitar dependência circular entre auth e provisionamento:

```
P0  ✅ coverage.include + exclusão de entidade removida
P0  ✅ banco de teste workscale_test + globalSetup + migrate deploy
P0  ✅ E2E de Companies com PostgreSQL real (sem mock de PrismaService)
P1  ✅ refatoração de companies: entidade rica + use cases + mappers
P1  ✅ testes unitários de entidade, use cases, repositório e mappers
P1  ✅ cobertura limpa de logger e PrismaService
P2  ✅ modelos + primeira migration do schema tenant
P2  ✅ config/env.validation.ts
P2  ✅ TenantSchema + runner de migrations (ledger/transação/lock)
P2  ✅ provision-company.use-case + Company.status + testes com banco real
P2  ✅ TenantPrismaService (LRU) + testes
2.1 ✅ Auth JWT/RBAC + User no tenant + login
2.1 ✅ TenantInterceptor + proteção de endpoints
2.1 ✅ Bootstrap do primeiro ADMIN + refresh token
```
