# DEPLOY — Work Scale Manager

Guia de deployment para produção (VPS/servidor com IP público) e desenvolvimento local.

---

## 1. Arquitetura de rede

```
Internet (HTTPS :443)
    │
    ▼
┌─────────────────────────────────────┐
│         VPS / Servidor              │
│                                     │
│  ┌──────────────┐   ┌────────────┐  │
│  │   nginx :80  │   │ nginx :443 │  │
│  │  (redirect)  │   │  (TLS)     │  │
│  └──────┬───────┘   └─────┬──────┘  │
│         │                 │          │
│         ▼                 ▼          │
│    ┌───────────────────────────┐    │
│    │  Docker network (bridge)  │    │
│    │                           │    │
│    │  ┌─────────┐   ┌───────┐  │    │
│    │  │ app:3500│   │db:5432│  │    │
│    │  └─────────┘   └───────┘  │    │
│    └───────────────────────────┘    │
└─────────────────────────────────────┘
```

- **nginx** termina TLS, faz redirect 80→443, proxy reverso para `app:3500`
- **app** só ouve na rede Docker interna (`3500`) + localhost do host (`127.0.0.1:3500` — dev only)
- **db** (PostgreSQL) só acessível dentro da rede Docker

---

## 2. Portas no firewall da VPS

Abra **apenas** estas portas no security group / ufw / iptables / cloud firewall:

| Porta    | Protocolo | Uso                              | Origem permitida                       |
| -------- | --------- | -------------------------------- | -------------------------------------- |
| **22**   | TCP       | SSH (admin)                      | Seu IP / CIDR da equipe                |
| **80**   | TCP       | HTTP (ACME challenge + redirect) | 0.0.0.0/0 (qualquer)                   |
| **443**  | TCP       | HTTPS (tráfego da aplicação)     | 0.0.0.0/0 (qualquer)                   |
| **5432** | TCP       | PostgreSQL                       | **NÃO ABRIR** — só rede Docker interna |

Exemplo com `ufw`:

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

---

## 3. Variáveis de ambiente (produção)

Crie `.env` no servidor (gitignored):

```env
NODE_ENV=production
DATABASE_URL=postgresql://workscale:<senha-forte>@postgres:5432/workscale
PORT=3500
TRUST_PROXY=true
JWT_SECRET=<gere-com-openssl-rand-base64-32>
JWT_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_IN=7d
ADMIN_API_KEY=troque-por-uma-chave-com-ao-menos-16-caracteres
AUTH_LOGIN_RATE_LIMIT=10
AUTH_REFRESH_RATE_LIMIT=30
AUTH_RATE_LIMIT_TTL_SECONDS=60
AUTO_REPROVISION_ON_BOOT=true
TENANT_POOL_MAX=5
TENANT_CLIENT_CACHE_MAX=10
REFRESH_TOKEN_CLEANUP_INTERVAL_HOURS=24
REFRESH_TOKEN_RETENTION_DAYS=30
```

> **Orçamento de conexões:** o teto de conexões de tenants é
> `TENANT_CLIENT_CACHE_MAX` × `TENANT_POOL_MAX` (padrão 10 × 5 = 50). Somando
> o pool global, o provisionamento e conexões operacionais, o total precisa
> ficar abaixo do `max_connections` do Postgres (padrão 100, do qual o
> superusuário ainda reserva algumas). Só aumente esses valores junto com o
> `max_connections` (ou com um pooler como PgBouncer), mantendo margem.

> **Importante:** `TRUST_PROXY=true` é obrigatório para o app ler `X-Forwarded-For/Proto` vindos do nginx e o logger registrar IPs reais.

---

## 4. TLS — Let's Encrypt por IP (sem DNS)

Esta aplicação suporta certificado **válido para IP público** (Let's Encrypt GA desde jan/2026).

### 4.1 Requisitos

- IP público IPv4 ou IPv6 roteável
- Portas **80 e 443** acessíveis da internet (firewall + security group)
- Docker Compose v2
- Certbot 5.4+ (já na imagem `certbot/certbot:latest`)

### 4.2 Como funciona

- Certificado **short-lived**: válido por **6 dias (160h)**
- Renovação **obrigatória a cada ~12h** (metade da vida útil, recomendação da LE)
- Challenge **apenas HTTP-01** (porta 80) ou TLS-ALPN-01 (porta 443)
- **NÃO** usa DNS challenge (não precisa de domínio)

### 4.3 Primeiro deploy — bootstrap HTTP

Antes de existir certificado, o nginx **não consegue subir** com a configuração TLS
(`nginx/nginx.conf` exige `fullchain.pem` e `privkey.pem`). Por isso o primeiro
deploy usa o override `docker-compose.bootstrap.yml`, que sobe o nginx em HTTP
puro e mantém o diretório do desafio ACME disponível. O passo a passo completo,
incluindo o que verificar em cada etapa, está na **seção 6.3**.

```bash
# 1. Suba app/db/nginx em modo bootstrap (sem TLS)
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  up -d --build postgres app nginx

# 2. Dry-run no staging (não salva cert, valida desafio)
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  --profile prod run --rm certbot certonly \
  --dry-run \
  --webroot --webroot-path /var/www/certbot \
  --ip-address <SEU_IP_PUBLICO> \
  --preferred-profile shortlived \
  --server https://acme-staging-v02.api.letsencrypt.org/directory
```

Se passar, o staging validou que o challenge HTTP-01 chega no nginx
(`/.well-known/acme-challenge/`) e retorna o token.

### 4.4 Emissão do certificado de produção

```bash
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  --profile prod run --rm certbot certonly \
  --webroot --webroot-path /var/www/certbot \
  --ip-address <SEU_IP_PUBLICO> \
  --preferred-profile shortlived \
  --cert-name workscale-ip \
  --deploy-hook /opt/workscale/deploy-hook.sh \
  --non-interactive --agree-tos --email <seu@email.com>
```

O certificado é salvo em `/etc/letsencrypt/live/workscale-ip/` no container
certbot. O deploy hook versionado em `nginx/deploy-hook.sh` copia
`fullchain.pem` e `privkey.pem` para `nginx/certs/` (bind mount compartilhado
com o nginx).

Confirme que os arquivos existem antes de subir a produção:

```bash
ls -l nginx/certs/fullchain.pem nginx/certs/privkey.pem

# Sobe o stack de produção com TLS
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

### 4.5 Renovação automática (OBRIGATÓRIA)

Crie um script de renovação que roda via cron/systemd timer a cada 12h:

**Arquivo:** `/opt/workscale/renew-certs.sh` (no host)

```bash
#!/usr/bin/env bash
set -euo pipefail

cd /opt/workscale  # onde está o docker-compose.yml

# Certbot decide se é hora de renovar. O deploy hook copia os arquivos
# para nginx/certs/ (volume compartilhado entre certbot e nginx).
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  --profile prod run --rm certbot renew \
  --webroot --webroot-path /var/www/certbot \
  --deploy-hook /opt/workscale/deploy-hook.sh

# Recarrega o nginx no host (o container certbot não tem acesso ao Docker)
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  exec -T nginx nginx -s reload
```

O deploy hook usado é o arquivo versionado `nginx/deploy-hook.sh`, montado no
container certbot em `/opt/workscale/deploy-hook.sh`. Ele apenas copia os
certificados para `/etc/nginx/certs` (bind mount de `nginx/certs`); o reload é
feito pelo script acima, no host.

**Permissões + timer systemd:**

```bash
chmod +x /opt/workscale/renew-certs.sh

# systemd timer (roda a cada 12h)
cat > /etc/systemd/system/workscale-certbot-renew.service <<'EOF'
[Unit]
Description=Renovação de certificado Let's Encrypt (short-lived)
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
WorkingDirectory=/opt/workscale
ExecStart=/opt/workscale/renew-certs.sh
EOF

cat > /etc/systemd/system/workscale-certbot-renew.timer <<'EOF'
[Unit]
Description=Timer para renovação de certificado a cada 12h

[Timer]
OnCalendar=*-*-* 00/12:00:00
Persistent=true
RandomizedDelaySec=15min

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now workscale-certbot-renew.timer
```

> **Alternativa sem systemd:** no Docker Compose, adicione um sidecar container com `certbot renew --deploy-hook ...` em loop (`while true; do ... sleep 12h; done`). O systemd é mais robusto.

---

## 5. TLS — Let's Encrypt por domínio (com DNS)

Se você tiver um domínio apontando para o IP, o fluxo é idêntico, **sem** `--ip-address` e **sem** `--preferred-profile shortlived` (certificado padrão de 90 dias, renovação a cada 60 dias). Use o bootstrap HTTP para o primeiro certificado:

```bash
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  --profile prod run --rm certbot certonly \
  --webroot --webroot-path /var/www/certbot \
  -d api.seudominio.com \
  --cert-name workscale-domain \
  --deploy-hook /opt/workscale/deploy-hook.sh \
  --non-interactive --agree-tos --email <seu@email.com>

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

A renovação usa o mesmo `renew-certs.sh` da seção 4.5.

---

## 6. Como subir a aplicação com Docker

Existem quatro formas de subir a stack. Cada uma usa um conjunto diferente de
arquivos Compose:

| Objetivo                        | Arquivos Compose                 | URL de teste               |
| ------------------------------- | -------------------------------- | -------------------------- |
| Dev local, HTTP                 | `docker-compose.yml`             | `http://localhost/health`  |
| Dev local, HTTPS (autoassinado) | `+ docker-compose.prod.yml`      | `https://localhost/health` |
| Primeiro boot em produção       | `+ docker-compose.bootstrap.yml` | `http://<IP>/health`       |
| Produção com TLS                | `+ docker-compose.prod.yml`      | `https://<IP>/health`      |

> **Regra de ouro:** use sempre o **mesmo par de `-f`** para subir, parar e
> derrubar. Se você sobe com `-f docker-compose.prod.yml` e depois roda
> `docker compose down` só com o arquivo base, o Compose entende que a
> configuração mudou e recria os containers.

Pré-requisitos comuns:

- Docker Engine + Docker Compose **v2** (`docker compose version`)
- `.env` criado a partir de `.env.example` (`cp .env.example .env`)
- Portas 80 e/ou 443 livres no host

### 6.1 Dev local — HTTP puro

Cenário mais simples: nginx em HTTP na porta 80, app na rede interna e
PostgreSQL acessível no host.

```bash
docker compose up -d --build
```

Confira:

```bash
docker compose ps
curl -i http://localhost/health
```

Resultado esperado:

```text
NAME              STATUS                   PORTS
workscale-app     Up (healthy)             127.0.0.1:3500->3500/tcp
workscale-db      Up (healthy)             0.0.0.0:5432->5432/tcp
workscale-nginx   Up                       0.0.0.0:80->80/tcp
```

```http
HTTP/1.1 200 OK
content-type: application/json

{"status":"ok","uptime":12.3,"timestamp":"..."}
```

- Swagger: `http://localhost/api/docs` (via nginx) ou
  `http://localhost:3500/api/docs` (direto no app).
- Neste modo **não existe HTTPS**: a porta 443 não é publicada. `https://localhost`
  falha com “could not send request”.

### 6.2 Dev local — HTTPS com certificado autoassinado

Use quando precisar testar o fluxo real de produção na sua máquina: redirect
80 → 443, cookies `Secure`, proxy `X-Forwarded-Proto`, Postman/Swagger em HTTPS.

Passo 1 — gerar o certificado (self-signed, válido para `localhost` e
`127.0.0.1`):

```bash
mkdir -p nginx/certs
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout nginx/certs/privkey.pem \
  -out nginx/certs/fullchain.pem \
  -subj '/CN=localhost' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
```

> Se `nginx/certs/` pertencer ao `root` (criado por um container antigo), rode
> antes: `sudo chown -R "$USER:$USER" nginx/certs`.

Passo 2 — conferir o certificado:

```bash
openssl x509 -in nginx/certs/fullchain.pem -noout -subject -dates -ext subjectAltName
```

```text
subject=CN = localhost
notBefore=Nov 30 23:24:00 2026 GMT
notAfter=Nov 30 23:24:00 2027 GMT
X509v3 Subject Alternative Name:
    DNS:localhost, IP Address:127.0.0.1
```

Passo 3 — subir com o override de produção (é ele que publica a 443 e monta
`nginx/certs/`):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Passo 4 — validar:

```bash
# aceita o certificado autoassinado
curl -k https://localhost/health

# valida o certificado contra a própria CA local
curl --cacert nginx/certs/fullchain.pem https://localhost/health

# confirma o redirect 80 -> 443
curl -I http://localhost/health
```

```http
HTTP/2 200
content-type: application/json

{"status":"ok","uptime":8.1,"timestamp":"..."}
```

Passo 5 — Postman:

- Coleção e ambiente: `docs/postman/WorkScaleManager.postman_collection.json`
  e `docs/postman/WorkScaleManager.postman_environment.json`.
- Use `https://localhost/health` (porta implícita **443**, nunca `:3500`).
- O Postman valida SSL por padrão e recusa o certificado autoassinado. Escolha
  uma das opções:
  - **Settings → General → SSL certificate verification → OFF**; ou
  - **Settings → Certificates → CA Certificates → Add** e importe
    `nginx/certs/fullchain.pem`.

Pontos de atenção:

- `nginx/certs/` é **gitignored**; nunca commite chave privada.
- Vale por 365 dias. Se regerar, reinicie o nginx:
  `docker compose -f docker-compose.yml -f docker-compose.prod.yml restart nginx`.
- Isso é **só para desenvolvimento**. Em produção o certificado vem do Certbot
  (seções 4 e 5); não copie o self-signed para o servidor.

### 6.3 Primeiro boot em produção — bootstrap HTTP

O `nginx.conf` de produção exige `fullchain.pem` e `privkey.pem` para iniciar.
Sem certificado o nginx entra em restart loop, e sem nginx não há como responder
ao desafio ACME que emite o certificado. O **bootstrap** resolve esse ciclo:
sobe o nginx em HTTP puro na porta 80 apenas para servir
`/.well-known/acme-challenge/`.

O que o `docker-compose.bootstrap.yml` altera:

```yaml
services:
  app:
    ports: !reset [] # app não é publicado no host
  nginx:
    volumes: !override
      - ./nginx/nginx.http.conf:/etc/nginx/nginx.conf:ro # HTTP, sem TLS
      - ./certbot/www:/var/www/certbot:ro
```

Passo 1 — subir em modo bootstrap:

```bash
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  up -d --build postgres app nginx
```

Valide por HTTP (a 443 ainda não existe):

```bash
curl -i http://<IP_PUBLICO>/health
```

Passo 2 — dry-run no staging do Let's Encrypt (não emite certificado, só valida
o desafio HTTP-01):

```bash
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  --profile prod run --rm certbot certonly \
  --dry-run \
  --webroot --webroot-path /var/www/certbot \
  --ip-address <IP_PUBLICO> \
  --preferred-profile shortlived \
  --server https://acme-staging-v02.api.letsencrypt.org/directory
```

Se o dry-run passar, o challenge chegou ao nginx e retornou o token.

Passo 3 — emitir o certificado de produção:

```bash
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  --profile prod run --rm certbot certonly \
  --webroot --webroot-path /var/www/certbot \
  --ip-address <IP_PUBLICO> \
  --preferred-profile shortlived \
  --cert-name workscale-ip \
  --deploy-hook /opt/workscale/deploy-hook.sh \
  --non-interactive --agree-tos --email <seu@email.com>
```

O `deploy-hook.sh` copia `fullchain.pem` e `privkey.pem` para `nginx/certs/`
(bind mount compartilhado com o nginx). Confirme:

```bash
ls -l nginx/certs/fullchain.pem nginx/certs/privkey.pem
```

Passo 4 — trocar para o modo produção com TLS (seção 6.4).

> O bootstrap é **temporário**. Depois que o certificado existe, todo `up` deve
> usar `docker-compose.prod.yml`.

### 6.4 Produção com TLS

Com o certificado em `nginx/certs/`:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Valide:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
curl -i https://<IP_OU_DOMINIO>/health
curl -I http://<IP_OU_DOMINIO>/health # deve responder 301 para https
```

A renovação automática (obrigatória para o perfil short-lived) está na seção 4.5.

### 6.5 Parar, subir de novo e persistência

```bash
# parar mantendo containers, volume e certs
docker compose -f docker-compose.yml -f docker-compose.prod.yml stop

# remover containers mantendo volume e certs
docker compose -f docker-compose.yml -f docker-compose.prod.yml down

# subir de novo sem rebuild
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# rebuild quando mudou código/config do app
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build app nginx
```

O que persiste:

| Item          | Onde fica                        | Sobrevive a `down`? |
| ------------- | -------------------------------- | ------------------- |
| Banco         | volume Docker `pgdata`           | sim                 |
| Certificados  | `nginx/certs/` no host           | sim                 |
| Código/config | imagem + arquivos do repositório | sim                 |

> `docker compose ... down -v` **apaga o volume `pgdata`**, ou seja, o banco
> inteiro. Use apenas quando quiser recomeçar do zero.

### 6.6 Diferenças entre os arquivos Compose

**Dev local (`docker-compose.yml`)**

```yaml
app:
  ports:
    - '127.0.0.1:3500:3500' # só host local
nginx:
  volumes:
    - ./nginx/nginx.http.conf:/etc/nginx/nginx.conf:ro
    - ./certbot/www:/var/www/certbot:ro
certbot:
  profiles: [prod] # não sobe em dev
```

**Produção (`docker-compose.prod.yml`)**

```yaml
services:
  app:
    ports: !reset [] # app só na rede Docker interna
  nginx:
    ports: !override
      - '80:80'
      - '443:443'
    volumes: !override
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/certs:/etc/nginx/certs:ro
      - ./certbot/www:/var/www/certbot:ro
```

**Bootstrap (`docker-compose.bootstrap.yml`)**

Mantém o nginx em HTTP (desafio ACME) e remove a porta pública do app. Use só
até o certificado ser emitido.

---

## 7. Docker Compose & Health Check

- **Health Check** no `docker-compose.yml` valida `/health` via proxy, não `/companies`.
- **Nginx** responde `/health` via proxy para o app, não diretamente.
- **Teste local (dev, HTTP):** `curl http://localhost/health` (200, JSON do app) e
  `curl -H "x-admin-key: $ADMIN_API_KEY" http://localhost/companies` (200; sem o header, 403).
- **Teste local (dev, HTTPS autoassinado):** `curl -k https://localhost/health`
  após seguir a seção 6.2.
- **Teste em produção (TLS):** `curl https://<IP_OU_DOMINIO>/health`.
- **Monitoramento:** o healthcheck do Docker usa o endpoint `/health` (via proxy),
  que reflete o estado real do app.
- **Nota:** `/companies` continua disponível via proxy, mas não é usado como healthcheck.

---

## 8. Checklist de go-live

- [ ] VPS com IP público e portas 80/443/22 abertas
- [ ] `.env` com segredos fortes (`JWT_SECRET`, `DATABASE_URL`)
- [ ] Bootstrap HTTP sobe: `docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml up -d --build postgres app nginx`
- [ ] Dry-run staging passa (`--dry-run --server ...staging...`)
- [ ] Certificado de produção emitido (`certbot certonly ...`)
- [ ] `nginx/certs/fullchain.pem` e `nginx/certs/privkey.pem` existem
- [ ] Stack de produção sobe: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`
- [ ] `deploy-hook.sh` copia certs para `nginx/certs/`; reload do nginx é feito pelo script de renovação
- [ ] Timer systemd `workscale-certbot-renew.timer` ativo e testado
- [ ] Logs do app mostram IPs reais via `X-Forwarded-For` (logger)
- [ ] Health checks: `GET /health` (nginx proxy → app) e app healthy
- [ ] Backup do volume `pgdata` configurado (cron/pg_dump/s3)

---

## 9. Troubleshooting rápido

| Sintoma                                          | Causa provável                                          | Ação                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `nginx` em restart com `cannot load certificate` | `nginx/certs/fullchain.pem`/`privkey.pem` ausentes      | Use o bootstrap HTTP (6.3) e emita o certificado antes de subir com `docker-compose.prod.yml`             |
| `https://localhost` falha em dev                 | Subiu sem o override de produção (só porta 80)          | Suba com `-f docker-compose.prod.yml` e siga a seção 6.2                                                 |
| Postman: erro de SSL / “could not send request”  | Certificado autoassinado ou porta errada                | Desligue SSL verification (ou importe o cert) e use `https://localhost` (443), nunca `:3500`             |
| `https://localhost:3500` não conecta             | No modo prod o app não publica a 3500 no host           | Acesse pelo nginx: `https://localhost/health`                                                            |
| `certbot certonly` falha no challenge            | Porta 80 bloqueada / nginx não servindo `/.well-known/` | Verifique firewall e se o nginx está no modo bootstrap: `curl http://IP/.well-known/acme-challenge/test` |
| `docker compose exec certbot` falha              | O certbot é one-off (não fica rodando)                  | Use `docker compose ... --profile prod run --rm certbot ...`                                             |
| Certificado expirou no navegador                 | Renovação não rodou / deploy-hook falhou                | `systemctl status workscale-certbot-renew.timer`, veja logs do hook                                      |
| App não recebe IP real no logger                 | `TRUST_PROXY` não está `true`                           | Confirme env no container app: `docker compose exec app env                                              | grep TRUST` |
| Erro 502 no nginx                                | App não healthy / porta errada no upstream              | `docker compose ps`, `docker compose logs app`                                                           |

---

## 10. Segurança adicional recomendada

- **Fail2ban** no SSH (porta 22)
- **Rate limit** no nginx (`limit_req_zone`) para APIs sensíveis
- **Headers de segurança** no nginx:
  ```nginx
  add_header X-Frame-Options "DENY";
  add_header X-Content-Type-Options "nosniff";
  add_header Referrer-Policy "strict-origin-when-cross-origin";
  ```
- **Backup offsite** do volume `pgdata` (diário + retenção)
- **Monitoramento**: uptime (health `/health`), cert expiry (Certbot expõe via `certbot certificates`), logs centralizados

---

## 11. Referências

- Let's Encrypt IP certificates: <https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability.html>
- Certbot short-lived profile: <https://eff-certbot.readthedocs.io/en/stable/using.html#short-lived-certificates>
- Nginx TLS config (Mozilla SSL Config Generator): <https://ssl-config.mozilla.org/>
