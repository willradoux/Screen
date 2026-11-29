# Screen — contexto para agentes e colaboradores

Atualizado em 29/11/2026 com base no código (último commit de produto: `07d5726`). Este arquivo é um ponto de partida: leia o código e a documentação atuais antes de
implementar. Onde este arquivo e o código divergirem, vale o código.

## O projeto e as pessoas

**Screen** (nome técnico dos pacotes e métricas: `screem`) é a plataforma de chamadas,
transmissão de tela, câmera e microfone da comunidade **Acelera DEV** (cerca de mil membros no
Discord). Serve para lives e reuniões da comunidade com controle próprio, ligadas ao servidor do
Discord, sem depender das restrições de transmissão dos canais de voz nem de uma reunião
externa. Site da comunidade: <https://aceleradev.com.br/>.

| Quem | Responsabilidade |
| --- | --- |
| **Will** (`willradoux`) | Dono e idealizador do produto. Responde por frontend, backend, bot e infra/VPS; define prioridades, valida a experiência e aprova qualquer mudança que mexa em produção (deploy, VPS, banco). |
| **Colaboradores da comunidade** | Ajudam de vez em quando, por PR. |
| **PC** | Dono/referência da comunidade Acelera DEV e parte interessada nas lives e reuniões. Não atribuir a ele aprovação técnica nem acesso administrativo sem confirmação. |
| **Membros, mods e admins** | Usuários finais; os papéis vêm dos cargos do Discord e das configurações do Screen. |

Repositório: <https://github.com/willradoux/Screen> (público). Nunca adicionar credenciais,
tokens, IDs sensíveis de bootstrap nem dados pessoais a este arquivo.

## Fluxos do produto

1. **Live ligada à voz do Discord:** a pessoa entra num canal de voz da categoria configurada; o
   bot cria ou reutiliza uma sala e publica um embed com link `/call/<sala>` no canal de texto
   configurado. Ao abrir, faz login com Discord; a API confere a guilda e, para membros comuns, a
   presença **naquele** canal de voz, e só então emite o token do LiveKit. Ao sair da voz, a
   pessoa tem uma tolerância (`graceSeconds`, padrão 30 s) antes de ser removida.
2. **Reunião da comunidade:** um admin cria ou agenda via `/reuniao` ou painel, com título,
   horário, cargos admitidos e avisos/lembretes no Discord. Quem tem o cargo entra pelo site sem
   precisar estar na voz.
3. **Moderação:** silenciar, remover ou banir da sala, palestrantes, modo palco, encerrar sala e
   auditoria. Regras aplicadas no **backend** e nos grants do LiveKit, nunca só na UI.

O link identifica a sala, mas **não é credencial**. Exceção implementada: `MOD` e `ADMIN` entram
em live sem estar na voz (`apps/api/src/modules/rooms/access.ts`); ainda falta confirmar se é o
desejado.

## Arquitetura em uma página

Detalhes em [`docs/02-arquitetura.md`](docs/02-arquitetura.md) e [`docs/infra/README.md`](docs/infra/README.md).

| Camada | Tecnologias | Onde roda |
| --- | --- | --- |
| App e LP | React 19 + TypeScript, Vite 6, Tailwind 4; dois builds (app e LP) servidos por nginx | Containers `web` e `landing` na VPS |
| API e bot | Node.js 22 + TypeScript, Express 5, Socket.IO, discord.js; **um processo só** | Container `api` na VPS |
| Estado e auth | MongoDB 7/Mongoose; Discord OAuth2; sessão por cookie httpOnly | Container `mongo` (só rede interna) |
| Mídia | LiveKit (SFU), Egress para gravação (com Redis), Coturn para redes restritivas | Containers na VPS |
| Proxy | Traefik do Coolify (hoje); Caddy depois da migração | Coolify / container `caddy` |
| Build e deploy | Coolify monta na VPS (hoje); GitHub Actions + GHCR depois da migração | VPS / GitHub |

Servidor: Hostinger KVM 1 (1 vCPU, 4 GB). **Produção hoje: Coolify**, com
`infra/coolify/docker-compose.yml`. **Depois do lançamento:** Caddy + deploy pelo GitHub Actions
(`infra/docker-compose.yml`, `docs/infra/migrar-do-coolify.md`). Decisão e porquê:
[`docs/adr/001-lancar-no-coolify-migrar-depois.md`](docs/adr/001-lancar-no-coolify-migrar-depois.md).
Vercel e Render não são usados. Até a migração, mudança de serviço, variável ou porta vale para os
dois composes.

Endereços:

- Domínio do app: `/dashboard` → salas; `/call/<sala>` → chamada; `/r/<sala>` → link antigo,
  redireciona para `/call/<sala>`; `/admin/*`, `/reunioes`, `/login`... → resto do app. No `/`: no
  Coolify não há o container `landing` e a LP é `/sobre` (o comportamento do `/` está em aberto);
  depois da migração, o `/` é a LP.
- Subdomínios próprios para a API (`/api/v1`, Socket.IO), o LiveKit e o TURN.
- O cookie de sessão usa `SESSION_COOKIE_DOMAIN` com o domínio-pai do app e da API.

## Estado real do repositório

- Monorepo npm workspaces: `apps/api`, `apps/web`, `packages/shared`. A API concentra REST,
  Socket.IO, bot, LiveKit, gravação por Egress, agendador, estatísticas, painel e métricas. O app
  tem login, salas, calls, reuniões, sala completa (palco, controles, efeitos, legendas, mãos,
  gravação, QR), painel de administração e PWA.
- Contratos em `docs/backend/` e OpenAPI em `/api/v1/docs`; front em `docs/frontend/README.md`.
- CI (`ci.yml`): `npm audit` de produção, lint, format, typecheck, testes (unitários e de
  integração com substitutos) e build. Os testes de ponta a ponta (Playwright, `apps/web/e2e`)
  **não** rodam no CI. Nada disso substitui teste real com Discord, LiveKit e redes móveis.
- **Deploy pelo Actions (`deploy.yml`) fica desligado até a migração:** os runs terminam "verdes"
  mas pulam tudo porque não existem as Variables `APP_DOMAIN`/`API_DOMAIN` no GitHub, e é para
  continuar assim enquanto a produção for o Coolify.
- Roadmap: fases 0–8 e 10 entregues (`docs/03-roadmap.md`); fase 9 parcial (faltam teste de carga
  e restauração de backup testada).

## Pontos em aberto

1. O que aparece no `/` do Coolify para quem chega deslogado (sem o container `landing`).
2. Depois do lançamento: a migração para Caddy + Actions (Variables e Secrets no GitHub, GHCR
   público ou login na VPS).
3. Decidir se a API vai para `APP_DOMAIN/api` (dispensa cookie de domínio-pai e CORS) ou fica em
   subdomínio.
4. Confirmar a exceção de staff entrar em live sem estar na voz.
5. Decidir se o estado em memória da API (tolerâncias, mãos, chat) pode se perder num deploy.
6. Backup fora da VPS, restauração testada, rotação de logs do Docker e monitoramento ativo
   (o Prometheus está configurado, mas não sobe em nenhum compose). No Coolify, os scripts
   `infra/scripts/backup.sh` e `restore.sh` não servem como estão.

## Escala

O objetivo é atender a comunidade (~1.000 membros) e, idealmente, centenas de espectadores,
**sem pressupor 500 transmissores simultâneos**. A KVM 1 limita CPU, memória e, sobretudo, banda
de saída. `docs/infra/teste-de-carga.md` propõe começar com **25 participantes e 5 publicando**;
não extrapolar para 500 sem medição real. Contas em `docs/infra/capacidade.md`.

## Instrução de trabalho para o agente

Comece por `README.md`, `docs/01-visao-geral.md`, `docs/02-arquitetura.md`, `docs/03-roadmap.md`
e a documentação da área afetada. Para o front, veja `apps/web/src/app/`,
`apps/web/src/features/`, `apps/web/src/shared/lib/api.ts` e `docs/frontend/README.md`; para o
back, `apps/api/src/`, `packages/shared/`, `docs/backend/` e o OpenAPI. Siga os padrões que já
existem no código. Antes de enviar mudança, rode `npm ci`, `npm run lint`, `npm run typecheck`,
`npm test` e `npm run build` conforme o impacto. Não reescreva histórico. Deploy, mudança na VPS
e migração de banco só com o ok do Will e num horário sem live. Informe sempre o que foi
implementado, o que foi testado de verdade e o que continua pendente.
