# 02 - Arquitetura

Atualizado em 29/11/2026 a partir do código (`apps/`, `packages/`, `infra/`, `.github/workflows/`).
Onde este documento e o código divergirem, vale o código: corrija o documento. Dúvidas que o
código não resolve estão em [Pontos em aberto](#pontos-em-aberto).

**Produção hoje: Coolify**, com `infra/coolify/docker-compose.yml`. **Próximo passo, depois do
lançamento: Caddy + deploy pelo GitHub Actions**, com `infra/docker-compose.yml`
([infra/migrar-do-coolify.md](infra/migrar-do-coolify.md)). O porquê está no
[ADR 001](adr/001-lancar-no-coolify-migrar-depois.md).

## Stack

| Camada | Tecnologia | Onde roda (hoje, no Coolify) |
|---|---|---|
| App (frontend) | React 19, TypeScript, Vite 6, Tailwind CSS 4, livekit-client, socket.io-client | Container `web` (nginx) na VPS |
| LP | O mesmo código da LP do app (`apps/web/src/features/landing`) | Dentro do `web`, em `/sobre` (o container `landing` só existe no compose do Caddy) |
| API + bot | Node.js 22, TypeScript, Express 5, Socket.IO 4, discord.js 14, zod | Container `api` na VPS (um processo só) |
| Banco | MongoDB 7 (Mongoose) | Container `mongo`, só rede interna |
| Autenticação | Discord OAuth2 + sessão por cookie httpOnly | Na API |
| Mídia | LiveKit 1.9 (SFU, WebRTC) | Container `livekit` |
| Gravação | LiveKit Egress 1.9 + Redis 7 | Containers `egress` e `redis` |
| NAT traversal | Coturn 4.6 (TURN/STUN) | Container `coturn` (rede do host) |
| Proxy e HTTPS | Traefik do Coolify (domínios configurados no painel) | Coolify, na 80/443 |
| Build e deploy | O Coolify clona o repositório e monta as imagens na própria VPS | Coolify na VPS |

Vercel e Render não são usados. Hospedagem: Hostinger KVM 1 (1 vCPU, 4 GB).

## Visão geral

```
                              +------------------------+
                              |        Discord         |
                              | OAuth2, REST, Gateway  |
                              +-----+------------+-----+
                                    ^            ^
                       OAuth2/REST  |            | Gateway (voice states, slash commands)
                                    |            |
 Navegador                          |            |
 +-----------+                +-----+------------+-----+        +-----------------+
 |    app    |  HTTPS / WSS   |  Traefik do Coolify    |        |  livekit (SFU)  |
 |           +--------------->|   domínio do app       +--> web (nginx)          |
 |           |                |   domínio da API       +--> api:3000 ----------->| 7880 (API/webhook)
 |           |                |   domínio do LiveKit   +--> livekit:7880         |
 |           |                +------------------------+        +---+-------------+
 |           |                                                      |      ^
 |           |  WebRTC direto: 7881/tcp, 7882/udp ------------------+      | redis
 |           |  TURN (redes restritivas): coturn 3478, 49152-49252/udp     |
 +-----------+                                                   +---------+---+
                                api ----> mongo (interno)        |   egress    |
                                api <---- recordings (volume) <--+ (gravação)  |
                                                                 +-------------+
```

O navegador fala com a **API** para tudo que é controle (login, salas, permissões, moderação,
chat) e fala **direto com o LiveKit** para a mídia, com um token de curta duração
(`JOIN_TOKEN_TTL_SECONDS`, padrão 600 s) emitido pela API.

Depois da migração, o Traefik é trocado pelo Caddy (`infra/caddy/Caddyfile`) e entra o
container `landing` no `/` do domínio do app. O resto do desenho não muda.

## Endereços

O app usa **um domínio só** para as telas. API, LiveKit e TURN ficam em subdomínios próprios
(no Coolify os domínios são definidos no painel; no compose do Caddy, por `APP_DOMAIN`,
`API_DOMAIN`, `LIVE_DOMAIN` e `TURN_DOMAIN`).

| Endereço | O que é | Quem atende |
|---|---|---|
| `/` | Hoje, no Coolify: o app (`web`); o que aparece para quem chega deslogado está sendo resolvido na task de infra (ponto em aberto 1). Depois da migração: a LP (`landing`) | `web` (hoje) / `landing` (depois) |
| `/sobre` | a LP dentro do app (quando `VITE_LANDING_URL` está vazio, como no Coolify) | `web` |
| `/dashboard` | lista de salas, início de quem está logado | `web` |
| `/call/<sala>` | a chamada | `web` |
| `/r/<sala>` | link antigo do bot; redireciona para `/call/<sala>` | `web` |
| `/login`, `/reunioes`, `/preferencias`, `/guia`, `/features`, `/admin/*` | o resto do app | `web` |
| `<domínio da API>/api/v1/*` | API REST, docs (`/api/v1/docs`), health (`/health`, `/ready`) | `api` |
| `<domínio da API>/socket.io` | Socket.IO | `api` |
| `<domínio do LiveKit>` | sinalização do LiveKit (WSS) | `livekit` |
| `<domínio do TURN>:3478` | TURN/STUN, sem proxy | `coturn` |

Rotas do app: `apps/web/src/app/App.tsx` e `apps/web/src/shared/lib/paths.ts`. O bot já manda
links `/call/<sala>` (`apps/api/src/discord/embeds.ts`).

### Cookies e CORS

Como a API está em outro subdomínio, o cookie de sessão precisa do domínio-pai:
`SESSION_COOKIE_DOMAIN=.screen.exemplo.com`, `SameSite=Lax`, `Secure`, `HttpOnly`
(`apps/api/src/modules/auth/auth.middleware.ts`). CORS e a checagem de origem liberam só
`CORS_ORIGINS` ou, se vazio, a `WEB_URL`, com `credentials: true`. O webhook do LiveKit fica
fora da checagem de origem e é validado pela assinatura.

## Pacotes do monorepo

npm workspaces, Node.js `>=22`.

```
apps/
  api/        API REST, Socket.IO, bot do Discord, LiveKit, agendador, gravações, métricas
  web/        o app (index.html) e a LP (landing.html), mesmo código, dois builds
packages/
  shared/     tipos e schemas mínimos (snowflake, papéis, tipo e status de sala, corpo de erro)
infra/
  coolify/docker-compose.yml   produção HOJE (Coolify)
  docker-compose.yml           produção DEPOIS da migração (Caddy + imagens do GHCR)
  docker-compose.dev.yml       desenvolvimento (Mongo + LiveKit dev)
  caddy/Caddyfile              proxy e HTTPS do compose do Caddy
  prometheus/                  configuração e alertas (o serviço não está em nenhum compose)
  scripts/                     ufw, backup, restore, teste de carga
.github/workflows/
  ci.yml                       lint, format, typecheck, testes, build, npm audit
  deploy.yml                   imagens no GHCR + atualização da VPS por SSH (para depois da migração)
```

`packages/shared` é pequeno: a maior parte dos tipos da API está duplicada à mão em
`apps/web/src/shared/lib/types.ts`.

## Backend (`apps/api`)

Um processo Node só (`src/main.ts`) monta tudo: API HTTP, Socket.IO, bot do Discord, agendador
de reuniões, limpeza de gravações e o servidor de métricas (porta interna `METRICS_PORT`). As
dependências são ligadas à mão em `main.ts` (sem container de injeção), e cada grupo de rotas só
é montado se as dependências dele existirem (`src/app.ts`). Sem `DISCORD_BOT_TOKEN` a API sobe
sem bot e sem salas (proibido em produção, `src/config/env.ts`).

| Módulo (`src/modules`, salvo indicação) | Responsabilidade |
|---|---|
| `auth` | OAuth2 do Discord, sessão em Mongo, `/auth/me`, logout, redirect seguro |
| `discord` (`src/discord`) | Bot (discord.js), cache de voice states, embeds, `/config`, `/reuniao`, `/screen`, canal de logs |
| `rooms` | Salas (live e reunião), acesso, entrada (token LiveKit), presença, sessões de mídia, anúncios |
| `meetings` | Criar, agendar, editar, abrir, cancelar, lembretes (agendador) e relatório |
| `moderation` | Mutar, remover, banir, palestrantes, mãos levantadas, edição de sala |
| `permissions` | Papéis (MEMBER, MOD, ADMIN), capacidades e resolução de cargos do Discord |
| `livekit` | Gateway do servidor LiveKit e webhook assinado |
| `recordings` | Gravação por Egress, download e retenção (`RECORDING_RETENTION_DAYS`) |
| `settings` | Configurações da guilda (categoria, canais, cargos, limites, tolerância) |
| `stats`, `audit` | Estatísticas do painel e auditoria de ações sensíveis |
| `health`, `docs` | `/health`, `/ready` (pinga o Mongo) e OpenAPI em `/api/v1/docs` |
| `realtime` (`src/realtime`) | Socket.IO autenticado pela sessão, chat, emissor de eventos |
| `observability` | Métricas Prometheus com prefixo `screem_` |
| `shared` (`src/shared`) | Logger (pino), erros, validação (zod), origem, agendador, cripto |
| `dev` (`src/dev`) | Discord de mentira (`DEV_FAKE_DISCORD=true`, só com `NODE_ENV=development`) |

**Estado em memória.** A tolerância de quem sai da voz (`presence.ts`), o cache de voice states
(`voice-cache.ts`), a fila de mãos levantadas (`hand-queue.ts`) e o chat com limite de envio
(`realtime/chat.ts`) vivem na memória do processo. Consequência: **a API roda com uma réplica
só**, e um reinício (deploy da API) derruba os sockets e zera esse estado. A mídia não cai,
porque está no LiveKit.

Contratos: [backend/](backend/README.md) e OpenAPI (`apps/api/openapi.json`, servido em
`/api/v1/docs`).

## Frontend (`apps/web`)

SPA em React Router. Rotas pesadas (sala, painel de admin, LP) são carregadas sob demanda. A LP
pode sair num build próprio (`vite build --mode landing` → `dist-landing`, arquivos em `/lp/`),
sem o roteador nem o login, para o container `landing` do compose do Caddy. No Coolify esse
container não existe e a LP é a rota `/sobre` do próprio app.

As URLs do backend entram no JavaScript **no build** (`VITE_API_URL`, `VITE_SOCKET_URL`,
`VITE_LANDING_URL`): mudar domínio exige novo build (Redeploy no Coolify). O nginx
(`apps/web/nginx.conf`) serve os arquivos com CSP, HSTS e cache longo em `/assets/`, e responde
`/healthz`.

Detalhes: [frontend/README.md](frontend/README.md).

## Fluxo 1: entrar numa live

```
Membro entra num canal de voz da categoria configurada
  -> Gateway do Discord manda voiceStateUpdate ao bot (dentro da API)
  -> Se não há sala aberta para o canal: cria Room (type=LIVE) no Mongo
  -> Bot publica um embed com botão no canal de texto configurado
     (uma vez por sala; depois só edita o embed)
  -> Membro abre https://<domínio do app>/call/<roomId>
  -> Sem sessão: /login -> OAuth2 do Discord -> volta para a sala
  -> App chama POST /api/v1/rooms/:id/join
  -> API confere guilda, papel, banimento e presença naquele canal de voz
     (MOD e ADMIN podem entrar sem estar na voz, apps/api/src/modules/rooms/access.ts)
  -> API responde com token do LiveKit + permissões
  -> App conecta no LiveKit (WSS) e publica/assiste
```

## Fluxo 2: login com Discord

```
App      -> GET  /api/v1/auth/discord            (redireciona ao Discord)
Discord  -> GET  /api/v1/auth/discord/callback?code=...&state=...
API         troca o code, busca o usuário e o membro da guilda,
            cria a sessão (Mongo + cookie httpOnly) e redireciona ao app
App      -> GET  /api/v1/auth/me                 (usuário e papel)
```

Veja [backend/autenticacao.md](backend/autenticacao.md).

## Fluxo 3: reunião

```
Admin usa /reuniao ou o painel (título, horário, cargos admitidos)
  -> API cria Room (type=MEETING, status=SCHEDULED, startsAt)
  -> Bot publica o aviso com botão
  -> Agendador (a cada SCHEDULER_INTERVAL_SECONDS) manda os lembretes,
     abre a sala no horário e encerra reunião vazia (EMPTY_MEETING_END_MINUTES)
  -> Membros com o cargo entram sem precisar estar na voz
```

Veja [backend/reunioes.md](backend/reunioes.md).

## Fluxo 4: quem sai da voz perde a live

```
Membro sai do canal de voz
  -> voiceStateUpdate
  -> API marca a saída e inicia a tolerância (graceSeconds, padrão 30 s, nas configurações)
  -> Se não voltar: remove do LiveKit e avisa o app pelo Socket.IO
```

A tolerância é um timer em memória: se a API reiniciar no meio, o timer some (ponto em aberto).

## Build e deploy

**Hoje (Coolify).** O recurso do Screen no Coolify usa o Build Pack "Docker Compose" com
`infra/coolify/docker-compose.yml`. O Coolify clona o repositório, monta as imagens `api` e `web`
na própria VPS e sobe a stack; as variáveis vêm da aba "Environment Variables" e os domínios do
painel. Passo a passo em [infra/deploy-coolify.md](infra/deploy-coolify.md).

**Depois da migração (Caddy + Actions).** Já está no código, mas ainda não roda:

```
push no main
  -> CI (ci.yml): npm audit (prod), lint, format, typecheck, testes, build
  -> Deploy (deploy.yml), só se o CI passou:
       1. vê o que mudou desde o último deploy que deu certo
       2. monta só as imagens que mudaram (screen-api, screen-web, screen-landing),
          com tag :latest e :<commit>, e guarda no GHCR
       3. SSH na VPS: git checkout <commit>, pull das imagens que mudaram,
          docker compose up -d (só recria o que mudou), reload do Caddy se infra/ mudou
```

Enquanto as Variables `APP_DOMAIN` e `API_DOMAIN` não existirem no GitHub, o Deploy pula tudo
(e termina verde); sem o Secret `VPS_HOST` ele não toca na VPS. O CI roda normalmente nos dois
cenários. Passo a passo da troca em [infra/migrar-do-coolify.md](infra/migrar-do-coolify.md).

## Decisões de arquitetura (ADRs resumidos)

| # | Decisão | Motivo |
|---|---|---|
| ADR-1 | Frontend e backend separados | O app é estático (nginx) e pode ser trocado sem mexer na API |
| ADR-2 | LiveKit como SFU | Escala melhor que P2P para salas com plateia, SDKs prontos, moderação por API |
| ADR-3 | A API emite os tokens do LiveKit | Autorização centralizada; o LiveKit nunca confia no cliente |
| ADR-4 | Sessão por cookie httpOnly | Não expõe token ao JavaScript; exige domínio-pai comum entre app e API |
| ADR-5 | Bot e API no mesmo processo | Compartilham regras de permissão e o cache de voz; custo: uma réplica só |
| ADR-6 | Socket.IO só para controle e estado | A mídia vai direto no LiveKit |
| ADR-7 | Presença e permissões validadas no backend | Nunca confiar no cliente; regras também nos grants do LiveKit |
| ADR-8 | Contrato documentado (docs + OpenAPI) | Permite trocar o frontend sem retrabalho |
| ADR-9 | App num domínio só (`/`, `/dashboard`, `/call/<sala>`) | Endereço único para a comunidade; o link antigo `/r/` continua valendo |
| ADR-10 | [Lançar no Coolify, migrar para Caddy + Actions depois](adr/001-lancar-no-coolify-migrar-depois.md) | Pôr no ar logo com o que já funciona; organizar a infra depois |

## Pontos em aberto

O código não responde estes pontos. Quem decide é o Will.

1. **O `/` no Coolify.** O compose do Coolify não tem o container `landing`. Falta definir (e
   testar) o que quem chega deslogado vê no `/`: a LP em `/sobre` ou o `landing` dentro do
   compose do Coolify.
2. **Deploy automático no Coolify.** O guia de migração diz que o deploy automático do Coolify
   quebrou. Confirmar se o deploy do lançamento é pelo botão Redeploy ou por webhook.
3. **API, LiveKit e TURN em subdomínios.** Colocar a API em `<domínio do app>/api` dispensaria o
   `SESSION_COOKIE_DOMAIN` e o CORS, mas muda o redirect do OAuth no Discord e as variáveis de
   build. Ainda não foi decidido.
4. **Exceção de staff na live.** MOD e ADMIN entram numa live sem estar na voz. A descrição
   original do produto dizia que quem não está na call não entra. Confirmar se é o desejado.
5. **Tolerância e reinício.** Timers de tolerância, mãos levantadas e chat vivem em memória e
   somem num deploy da API. Definir se isso é aceitável ou se vai para o Mongo.
6. **Imagens no GHCR (depois da migração).** Os pacotes nascem privados: deixá-los públicos ou
   fazer `docker login ghcr.io` na VPS com um token só de leitura.
