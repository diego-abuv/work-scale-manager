# CLAUDE.md

Este arquivo é o ponto de entrada para o Claude Code. As regras de trabalho
(comandos, convenções, verificação antes de commitar, cobertura, commits e
PRs) vivem em `AGENTS.md` — leia-o como fonte principal. A especificação do
sistema (escopo, implementado, a implementar e decisões) vive em
`docs/SCOPE.md`.

@AGENTS.md

## Resumo rápido

- API NestJS (ESM, Node v24) para gestão de escalas de trabalho, multi-tenant
  (schema `tenant_` + UUID sem hífens), público B2B (empresas/RH).
- Stack: NestJS · Prisma · PostgreSQL · JWT/RBAC · class-validator · Swagger · Vitest.
- Arquitetura: Clean Architecture (`domain` / `application` / `infrastructure` / `presentation`),
  com use cases separados e mappers explícitos.
- E2E usa PostgreSQL real (`workscale_test`); unitários rodam sem banco.
- Escopo completo e contexto legal: `docs/SCOPE.md`.

## Comandos essenciais

```bash
npm run start:dev     # dev
npm run lint          # eslint
npm run type-check    # tsc --noEmit
npm run test          # vitest
npm run build         # build
docker compose up -d  # Postgres local
```

