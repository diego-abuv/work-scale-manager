# SCOPE — Work Scale Manager

Especificação do sistema: o que ele é, o que já está implementado, o que será
implementado e como, e as decisões de arquitetura vigentes. Fonte da verdade
do produto; atualizar sempre que houver mudança de decisão. As regras de
trabalho no repositório (commits, verificação, testes, convenções) ficam no
[`AGENTS.md`](../AGENTS.md).

---

## 1. Contexto e objetivo

A PEC 221/19 altera o artigo 7º da Constituição para:

- Reduzir a jornada de **44h para 40h semanais** (transição: 42h em até 60 dias, 40h em 14 meses).
- Garantir **dois dias de repouso semanal remunerado**, preferencialmente consecutivos e um aos domingos.
- Encerrar a **escala 6x1** (implantação das duas folgas em até 60 dias após promulgação).
- Manter os salários atuais (redução sem perda salarial).
- Excetuar quem tem jornada ≤ 40h e empregados de nível superior com remuneração ≥ ~R$ 21,1 mil.

**Status:** aprovada em dois turnos na Câmara (27/05/2026); segue para o Senado.

**Problema:** empresas e RH precisam reorganizar escalas e jornadas de forma
consistente, auditável e em conformidade com a transição legal, sem quebrar o
funcionamento da operação.

**Objetivo:** SaaS multi-tenant de gestão de escalas e jornadas, com foco em:

- Modelar escalas de forma **genérica e configurável** por empresa (6x1, 5x2, 12x36, turnos etc.).
- Gerar escalas mensais a partir de padrões configurados.
- Simular a transição de padrão (ex.: 6x1 → 5x2) mostrando onde falta gente.
- Gerenciar solicitações de troca de escala com aprovação do RH.
- Ser **multi-tenant** desde o início, para servir múltiplas empresas de forma isolada.

**Público-alvo:** empresas / RH (B2B). Os usuários do sistema são ADMIN e HR,
responsáveis por definir as escalas, e o funcionário comum, com acesso
limitado às próprias informações (seção 3.10). O vínculo `User.employeeId` já
modela essa relação e deve ser mantido.

**Relação com o MVP:** o projeto é um **MVP construído com arquitetura de
produto** — a primeira versão utilizável já nasce multi-tenant, com
autenticação completa e padrões de qualidade de SaaS, em vez de ser um
protótipo descartável a ser reescrito depois. "MVP" delimita o escopo
funcional inicial, não a qualidade da fundação.

**Objetivo do dono do projeto:** aprender construindo um sistema robusto —
Clean Architecture, stack moderna de mercado (NestJS, TypeScript, Prisma,
PostgreSQL) e um problema real de otimização com restrições da legislação
trabalhista. A usabilidade final importa desde o desenho, e existe a
possibilidade futura de o sistema virar produto.

---

## 2. Implementado

Estado desta branch. Ao mergear, esta tabela continua válida: o que está
implementado aqui passa a estar implementado na branch de destino, sem
precisar reescrever referências a branches.

| Funcionalidade | Status |
| --- | --- |
| Fundação: Docker/Postgres, Dockerfile multi-stage, env validada, Swagger, Postman | ✅ Implementado |
| Companies: CRUD com entidade rica, use cases e mappers; E2E com PostgreSQL real | ✅ Implementado |
| Multi-tenant por schema: `TenantSchema`, runner de migrations com ledger/lock/checksum, provisionamento idempotente, `TenantContext`, `TenantPrismaService` com cache LRU | ✅ Implementado |
| Auth JWT/RBAC: login resolvendo o tenant pelo `companyId`, `TenantInterceptor`, guards, `/companies` com `x-admin-key`, seed do primeiro ADMIN | ✅ Implementado |
| Refresh token opaco (só hash SHA-256), rotação a cada uso, revogação no logout | ✅ Implementado |
| Gestão de usuários: listar (ADMIN/HR), bloquear/desbloquear e deletar (ADMIN), trocar a própria senha, revogação imediata do access token de bloqueado/deletado | ✅ Implementado |
| Hardening de auth: rate limit login/refresh, reprovisionamento automático de tenants `ACTIVE` no boot, pool por tenant limitado, rotação atômica de refresh com detecção de reuso, `ValidationPipe` global com whitelist, timing equalizado no login, 401 genérico para empresa inexistente/não `ACTIVE` e tenant desatualizado (P2021/P2022), política de senha forte, limpeza periódica de refresh tokens, Swagger com esquema `x-admin-key` | ✅ Implementado |
| Follow-ups de hardening: orçamento global de conexões com teto configurável de clients, reprovisionamento no boot em segundo plano sem bloquear a subida (antes da limpeza de refresh), política de senha com fonte única no domínio consumida pelos DTOs, `companyId` não-UUID em JWT responde 401, mensagem única para refresh inválido/revogado, E2E de senha fraca e de empresa `PENDING`/`FAILED`, helper `configureTestApp` nos E2E | ✅ Implementado |
| Qualidade de código: `UserRole`/`USER_ROLES` no `shared`, guards nos providers, `expiresIn` tipado sem cast, mensagens e Swagger em inglês, remoção local de `.gitkeep` do auth e dos órfãos `tenant-table-not-found` | ✅ Implementado |
| Departamentos e funcionários: CRUD por tenant sem deleção física (`isActive`, desativar/reativar), nome de departamento único, funcionário com e-mail e CPF únicos (CPF validado por dígito verificador e guardado só com dígitos), departamento obrigatório e ativo, `terminationDate` opcional, listagens paginadas com busca; ADMIN/HR gerenciam, EMPLOYEE só vê o próprio registro em `GET /employees/me`; usuário EMPLOYEE exige vínculo com funcionário, funcionário pode existir sem login | ✅ Implementado |
| Modelos `WorkSchedule`, `Shift`, `ShiftSwap` no schema do tenant | 🟡 Só modelagem (rascunho da fundação, sem API) |

---

## 3. A implementar

Na ordem combinada, cada etapa em sua própria branch.

### 3.1 `chore/code-quality` — resíduo remoto

Os itens de qualidade de código foram implementados (ver tabela
"Implementado"). Resta apenas a remoção remota dos arquivos apagados
localmente, porque o conector de publicação não publica deleções: os 4
`.gitkeep` do módulo auth e os órfãos `tenant-table-not-found.ts` e seu
spec continuam no repositório remoto até serem removidos pelo clone do dono
do projeto ou por um merge que inclua as deleções. Os 12 `.gitkeep` dos
módulos futuros (departments/employees/work-schedules) e o de migrations
foram mantidos de propósito, até esses módulos nascerem.

### 3.2 Follow-ups de hardening — resíduo futuro

Os itens de robustez e operação registrados a partir da revisão da branch de
hardening foram implementados (ver tabela "Implementado"). Resta apenas a
evolução do rate limit para deploy multi-réplica: hoje o storage é em memória,
por instância, e o limite é só por IP. Quando houver mais de uma réplica,
evoluir para storage distribuído e limite por conta.

### 3.3 Departamentos e funcionários — implementado

CRUD de departamentos e funcionários por tenant implementado (ver tabela
"Implementado"): sem deleção física, desativação com `isActive`, CPF
validado, ADMIN/HR gerenciam e funcionário só vê o próprio registro.
Decisão registrada: funcionário é registro de RH e pode existir sem login;
login com papel EMPLOYEE, ao contrário, exige vínculo com um funcionário.

### 3.4 Turnos e padrões de escala

Nada fixo no código: cada empresa configura os próprios turnos, padrões e
necessidades, porque empresas diferentes precisam de funcionários em
períodos diferentes.

- **Turno** cadastrável por empresa: nome, início e fim, podendo cruzar a
  meia-noite (ex.: noite 19h–07h). O sistema não conhece "manhã"/"tarde"/"noite".
- **Padrão de escala** como ciclo que se repete (6x1, 5x2, 12x36, 4x2): dias
  trabalhados e dias de folga. É esse cadastro que alimenta o combo de
  seleção no front.

### 3.5 Atribuição e geração mensal

- Atribuição liga funcionário, padrão, turno, **horário próprio** (entrada e
  saída do funcionário; o turno é o agrupamento para cobertura, horários
  exatos podem variar dentro da janela dele) e **data âncora**, que define em
  que ponto do ciclo ele começa — é a âncora que permite duas pessoas no
  mesmo 5x2 com folgas em dias diferentes.
- Turno **fixo por funcionário** no MVP; rodízio entre turnos é evolução
  futura (adiciona a regra do intervalo mínimo entre jornadas de forma séria).
- A atribuição guarda **histórico**: troca de padrão aprovada vale a partir de
  uma data, sem reescrever o passado.
- Geração: a partir das atribuições, gerar os dias trabalhados de cada
  funcionário no período, cada dia com o horário dele. A escala mensal é
  consequência do padrão, não digitação manual.

### 3.6 Cobertura e relatório de buracos

- **Necessidade de cobertura**: mínimo de pessoas por departamento + turno +
  dia da semana (ex.: produção, manhã, seg–sex: 10; sábado: 6; domingo: 4).
- **Relatório de buracos**: cruzar a escala gerada com a necessidade e mostrar
  onde a cobertura fica abaixo do mínimo, por departamento, turno e dia.
  Existe antes de qualquer otimização: primeiro enxergar o problema.
- É relatório **operacional** de cobertura, peça central da simulação; não
  confundir com relatórios de compliance legal, horas extras, adicional
  noturno e DSR, que seguem fora do escopo (seção 7).

### 3.7 Front-end

- Repositório separado, em **Next.js** (stack que o dono do projeto domina),
  consumindo a API pelo contrato do Swagger. Fora do escopo deste repositório
  e do MVP de back-end; é fase posterior, não exclusão definitiva.
- **Momento de nascer:** depois da geração de escala e do relatório de
  cobertura, **antes do otimizador**. Antes, a API ainda muda muito e o front
  seria refeito a cada ajuste de contrato (Swagger e Postman cumprem o papel
  de teste); depois do otimizador inteiro, o risco é construir a simulação
  sem nunca vê-la numa tela — a grade mensal com os buracos é uma experiência
  visual, e com front o projeto vira demonstrável.
- Ao nascer, decidir a autenticação no navegador com calma (onde o token
  fica, como o refresh funciona), para não desperdiçar a segurança do back-end.

### 3.8 Otimizador de escalas

- **Decisão: otimizador determinístico, não agente de IA.** Escala é problema
  de restrições duras — horas semanais máximas, folgas do padrão, intervalo
  mínimo entre jornadas e descanso semanal precisam ser garantidos. IA
  generativa é probabilística, pode gerar escala ilegal com aparência de
  correta, custa por chamada e não é reproduzível. Se a complexidade exigir,
  avaliar solver de restrições (ex.: OR-Tools); para o MVP, heurística própria.
- **Entrada:** funcionários com padrão, turno e horário; necessidade de
  cobertura por departamento, turno e dia da semana; regras duras da
  legislação e do padrão.
- **Busca:** distribuição equilibrada de âncoras, melhorada com busca local —
  mudar a âncora de um funcionário por vez, mantendo a troca apenas quando a
  cobertura melhora sem violar regra nenhuma.
- **Saída:** escala proposta + relatório dos buracos restantes.
- **Papel do RH:** o algoritmo não decide o padrão de ninguém. O RH decide
  "este departamento vai para 5x2"; o algoritmo responde qual é a melhor
  distribuição de folgas e onde falta gente. O humano decide, o sistema
  simula — essa simulação é a funcionalidade central do produto.
- **Conta da transição:** no 6x1 cada pessoa cobre 6 de cada 7 dias; no 5x2,
  5 de cada 7. Manter a mesma cobertura diária com a mesma carga diária exige
  cerca de **20% mais gente**, ou cobertura menor em alguns dias, ou
  redistribuição de horários. O algoritmo encontra a melhor distribuição
  possível e aponta onde falta gente, para o RH decidir entre contratar,
  remanejar ou aceitar a cobertura menor.

### 3.9 Cache de dados (avaliar)

- Hoje só existe o cache LRU de clients Prisma por tenant (seção 6). Sem
  cache de dados (memória ou Redis), intencionalmente: consultas atuais são
  leves e cache de dados traz o problema de invalidação.
- Na fase de escalas, avaliar cache para leituras pesadas e pouco mutáveis
  (ex.: grade mensal de uma empresa), sempre com medição antes de otimizar.

### 3.10 Funções do funcionário e troca de escala

Acesso limitado às próprias informações:

1. **Visualizar a própria escala** gerada para o período.
2. **Simular outras escalas**: escolher um padrão entre os já cadastrados
   pela empresa e ver como ficaria a escala dele, sem alterar nada. Simulação
   é só leitura e usa o mesmo motor de geração da escala oficial.
3. **Solicitar a troca para a escala simulada**: a solicitação fica pendente
   para HR/ADMIN decidirem — aprovar aplica o novo padrão a partir de uma
   data combinada; rejeitar mantém o atual. O funcionário acompanha o
   resultado da própria solicitação.

**Concorrência na decisão:** dois usuários HR/ADMIN podem abrir a mesma
solicitação ao mesmo tempo, um aprovar e o outro rejeitar. A **primeira
decisão registrada vence**; a segunda recebe conflito, sem sobrescrever a
primeira. Proteção pela mesma técnica da rotação atômica de refresh token:
atualização condicional no banco, que só altera a solicitação se ela ainda
estiver `PENDING`; se nenhuma linha for afetada, outra pessoa já decidiu e a
API responde **409** mostrando a decisão que venceu. Nada de ler, decidir em
memória e gravar por cima. Teste de concorrência obrigatório: duas decisões
simultâneas, exatamente uma vence.

---

## 4. Decisões de arquitetura vigentes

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
| Frontend       | Repositório separado (Next.js), fase posterior — seção 3.7       |
| Otimizador     | Determinístico (busca local), não agente de IA — seção 3.8       |

### 4.1 Multi-tenant: schema por UUID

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
  máximo configurável por `TENANT_CLIENT_CACHE_MAX`, padrão 10 clients); ao
  evictar, chama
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

> `TenantContext`, `TenantSchema`, o runner de migrations, o provisionamento
> de empresas e o `TenantPrismaService` estão implementados. O
> `TenantPrismaService` tem consumidor desde a Fase 2.1: o repositório de
> usuários do tenant (`PrismaUserRepository`) e o `TenantInterceptor`, que
> popula o `TenantContext` com o `companyId` do JWT validado.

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

A infra multi-tenant completa já existe; escalar é apenas criar novos schemas.
Remover um tenant (drop do schema) é irreversível e fica fora do escopo atual.

### 4.2 Prisma: dois schemas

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

### 4.3 Estrutura de pastas (Clean Architecture)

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

### 4.4 Convenções de camadas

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

### 4.5 Autenticação e autorização (Fase 2.1)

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
  violada é informada na resposta 400. A política tem fonte única no domínio
  (`password-policy.ts`): os DTOs validam com um validador customizado que
  consome as mesmas regras, inclusive o limite de 72 bytes UTF-8, sem
  duplicar limites nem expressões na apresentação. A comparação usa o mesmo erro genérico para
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
seria escopo além do necessário.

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

### 4.6 Infraestrutura

#### 4.6.1 Local

- **PostgreSQL via Docker** (`docker-compose.yml`).
- **App roda no host** (`npm run start:dev`), conectando ao container.
- Variável `DATABASE_URL` aponta para `localhost:5432`.

#### 4.6.2 Produção

- Banco em **serviço separado** (RDS, Neon, Cloud SQL, VM dedicada).
- App em container/instância própria.
- Separar app e banco é feito via configuração (`DATABASE_URL` por ambiente).

#### 4.6.3 Dockerfile

- Multi-stage build (`builder` -> `production`).
- Base `node:24-alpine`.
- `npm ci --omit=dev` no estágio final.
- Executar como usuário non-root.
- Copiar `dist` e **`prisma/tenant/migrations`** para o estágio de produção
  (o provisionamento lê esses SQL em runtime).
- O client Prisma é gerado em `src/generated` e compilado para `dist/generated`.

#### 4.6.4 Variáveis de ambiente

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
  API (padrão `true`), em segundo plano, sem bloquear o `listen`; a limpeza
  de refresh tokens só começa depois que o reprovisionamento termina.
- `TENANT_POOL_MAX` — máximo de conexões por pool de tenant (padrão 5,
  faixa 1–20).
- `TENANT_CLIENT_CACHE_MAX` — máximo de clients de tenant no cache LRU
  (padrão 10, faixa 1–1000). Orçamento de conexões: o teto de tenants é
  `TENANT_CLIENT_CACHE_MAX` × `TENANT_POOL_MAX` (padrão 50), que somado ao
  pool global e a conexões operacionais precisa ficar abaixo do
  `max_connections` do Postgres (padrão 100).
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

## 5. Modelo de dados

### 5.1 Modelo atual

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

### 5.2 Evolução prevista

O schema atual do tenant é um rascunho da fundação. O desenho da seção 3 deve
guiar a evolução dele:

- `WorkSchedule` evolui para **padrão de escala** como ciclo (dias trabalhados
  e de folga), não só nome e horas semanais.
- Novos modelos: **turno** por empresa (nome, início, fim, cruza meia-noite),
  **necessidade de cobertura** (departamento + turno + dia da semana +
  mínimo) e **atribuição** (funcionário + padrão + turno + horário próprio +
  data âncora, com histórico de vigência).
- `Shift` passa a ser o dia gerado a partir da atribuição.
- Solicitação de troca de escala do funcionário com status `PENDING` e
  decisão única sob concorrência (seção 3.10), evoluindo o `ShiftSwap` atual.

---

## 6. Cache

- **Existe:** cache LRU de clients Prisma por tenant (máx.
  `TENANT_CLIENT_CACHE_MAX`, padrão 10, seção 4.1), que evita abrir conexão
  nova a cada requisição; pool por tenant limitado (`TENANT_POOL_MAX`,
  padrão 5), com orçamento global de conexões documentado no deploy.
- **Não existe:** cache de dados (memória ou Redis). Toda requisição vai ao
  banco, inclusive a conferência do usuário a cada requisição autenticada —
  preço aceito para a revogação imediata funcionar.
- Avaliar cache de dados na fase de escalas, com medição (seção 3.9).

---

## 7. Fora do escopo

- Relatórios de compliance legal.
- Cálculo de horas extras, adicional noturno, DSR.
- Ponto eletrônico integrado.
- Remoção de tenant (drop do schema) — irreversível, sem fluxo definido.
