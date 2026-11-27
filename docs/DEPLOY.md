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
```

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
puro e mantém o diretório do desafio ACME disponível.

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

## 6. docker-compose.yml — diferenças dev vs produção

### Dev local (`docker-compose.yml`)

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

- O dev usa `nginx/nginx.http.conf`: **HTTP puro na porta 80**, sem certificado.
- Não existe HTTPS local por padrão; `https://localhost` só funciona com um
  certificado válido para `localhost` (não use o certificado de produção por IP).

### Produção (`docker-compose.prod.yml`)

```yaml
services:
  app:
    ports: !reset [] # app só na rede Docker interna
  nginx:
    volumes: !override
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/certs:/etc/nginx/certs:ro
      - ./certbot/www:/var/www/certbot:ro
```

- O override troca o nginx para `nginx/nginx.conf` (TLS 443) e remove a porta
  publicada do app.
- `nginx/certs/fullchain.pem` e `privkey.pem` precisam existir antes de subir.

### Bootstrap (primeiro certificado)

`docker-compose.bootstrap.yml` mantém o nginx em HTTP (para o desafio ACME) e
remove a porta pública do app. Use só até o certificado ser emitido.

**Uso:**

```bash
# Dev
docker compose up -d

# Bootstrap (antes do primeiro certificado)
docker compose -f docker-compose.yml -f docker-compose.bootstrap.yml \
  up -d --build postgres app nginx

# Produção (depois do certificado)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

---

## 7. Docker Compose & Health Check

- **Health Check** no `docker-compose.yml` valida `/health` via proxy, não `/companies`.
- **Nginx** responde `/health` via proxy para o app, não diretamente.
- **Teste local (dev, HTTP):** `curl http://localhost/health` (200, JSON do app) e
  `curl http://localhost/companies` (200).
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
| `nginx` em restart com `cannot load certificate` | `nginx/certs/fullchain.pem`/`privkey.pem` ausentes      | Use o bootstrap HTTP e emita o certificado antes de subir com `docker-compose.prod.yml`                  |
| `https://localhost` falha em dev                 | Dev usa HTTP puro na porta 80                           | Use `http://localhost`; HTTPS local exigiria certificado para `localhost`                                |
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
