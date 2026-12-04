# Screen

**Transmissão de tela, câmera e microfone para a comunidade Acelera DEV, sem os limites do Discord e só para quem está na call.**

[![Versão](https://img.shields.io/github/v/tag/willradoux/Screen?label=vers%C3%A3o&sort=semver)](CHANGELOG.md)
[![CI](https://github.com/willradoux/Screen/actions/workflows/ci.yml/badge.svg)](https://github.com/willradoux/Screen/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![LiveKit](https://img.shields.io/badge/WebRTC-LiveKit-FF6352)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Coolify-2496ED?logo=docker&logoColor=white)

<!-- media pendente -->
<p align="center">
  <img src="docs/media/hero.gif" alt="Screen em uso: entrada pela call do Discord e transmissão de tela na sala" width="900">
</p>

O Screen é uma plataforma open-source de chamadas e transmissão feita para o servidor Discord
**Acelera DEV**. Quando alguém entra num canal de voz habilitado, o bot manda na call um embed com
o botão da sala; a sala abre no navegador e só entra quem está naquela call. O mesmo site
hospeda as reuniões mensais do servidor, no lugar do Google Meet.

## O problema

A comunidade gosta de programar junto, transmitindo tela e câmera. No Discord isso esbarra em
limites de qualidade da transmissão e de quantas pessoas podem assistir. As reuniões mensais dependiam de uma ferramenta externa, fora do servidor e
sem ligação com os cargos de lá.

## A solução

Uma sala web ligada ao próprio servidor do Discord:

1. Um canal de voz habilitado ganha uma **sala de live** quando alguém entra nele.
2. O **bot** manda no chat da call um embed com o botão que abre a sala.
3. No site, a pessoa entra com **login do Discord**. O backend consulta o estado de voz e
   **só deixa entrar quem está naquela call**. Saiu da call, perde a live depois de uma
   tolerância (30 s por padrão).
4. Na sala, cada um transmite **tela, câmera e microfone** de forma independente, pelo
   **LiveKit** (WebRTC com SFU).
5. Admins criam e agendam **reuniões** pelo painel ou pelo comando `/reuniao`, com aviso no
   canal, lembretes, moderação e gravação.

As regras ficam todas no backend: permissões, presença na call e os grants do LiveKit são
validados no servidor, nunca no navegador.

## Funcionalidades

<!-- media pendente -->
<p align="center">
  <img src="docs/media/sala.png" alt="Sala com transmissão de tela, câmeras e chat" width="900">
</p>

**Na sala**

- Tela, câmera e microfone independentes, todos começam desligados.
- Destaque de quem compartilha tela e de quem está falando.
- Chat da sala em tempo real (Socket.IO), sem histórico guardado no servidor.
- Efeitos no navegador: fundo desfocado ou com imagem, efeitos de voz (robô, eco, rádio) e
  legendas ao vivo.
- Ajuste do vídeo na própria tela: preencher ou mostrar tudo, enquadramento e formato do quadro.
- QR code na entrada para abrir a sala no celular.

**Lives ligadas ao Discord**

- Sala aberta e encerrada pelo bot conforme a call enche e esvazia.
- Sessão de vídeo em espera quando ninguém está transmitindo, reativada ao entrar pelo link.
- Status das calls na página inicial: quem está em cada call e o link da sala.

**Reuniões**

- Criar na hora ou agendar (painel ou `/reuniao criar|agendar|reagendar|cancelar|encerrar|listar`).
- Aviso no canal com embed e botão, enviado quando o admin quiser, e lembretes automáticos.
- Abertura automática no horário, lista de presença e relatório no final.
- Moderação: silenciar (áudio, vídeo, tela), silenciar todos, desligar câmeras, expulsar, banir,
  promover palestrantes, modo palestra e fila de "pedir a palavra".
- Gravação pelo LiveKit Egress (grade, quem fala, só áudio, uma pessoa ou a tela de uma pessoa),
  com download pelo painel por 10 dias. *Experimental: ainda não foi testada com um Egress real.*

**Administração**

<!-- media pendente -->
<p align="center">
  <img src="docs/media/admin.png" alt="Painel de administração do Screen" width="900">
</p>

- Painel com visão geral, configurações por seletores (calls, canais, cargos, tempos), pessoas
  com acesso, estatísticas (7, 30 ou 90 dias), gravações e auditoria.
- Papéis MEMBER, MOD e ADMIN vindos dos cargos do Discord, com acesso extra dado pelo painel.
- Canal de logs no Discord e avisos de configuração incompleta, com "o que fazer" em cada erro.

**Interface**

<!-- media pendente -->
<p align="center">
  <img src="docs/media/inicio.png" alt="Início com as calls do servidor e as próximas reuniões" width="640">
  <img src="docs/media/celular.png" alt="Sala aberta no celular" width="240">
</p>

- Navegação no estilo do Discord: barra de seções, coluna do servidor com as calls e quem está
  em cada uma, próximas reuniões e salas ativas.
- Temas claros e escuros, instalável como app (PWA) e pensada para o celular.

Detalhes de cada recurso: [painel de administração e recursos](docs/painel-de-administracao.md).

## Arquitetura

```mermaid
flowchart LR
    user([Navegador])
    discord[(Discord<br/>OAuth2 e Gateway)]

    subgraph vps [VPS com Coolify]
        proxy[Traefik<br/>HTTPS]
        web[web<br/>React + nginx]
        api[api<br/>Express, Socket.IO<br/>e bot do Discord]
        mongo[(MongoDB)]
        livekit[LiveKit<br/>SFU WebRTC]
        egress[Egress<br/>gravação]
        redis[(Redis)]
        coturn[Coturn<br/>TURN/STUN]
    end

    user -->|HTTPS| proxy
    proxy --> web
    proxy --> api
    proxy --> livekit
    user <-->|mídia WebRTC| livekit
    user -.->|redes restritivas| coturn
    api <--> discord
    api --> mongo
    api -->|tokens e moderação| livekit
    livekit -->|webhook assinado| api
    livekit --- redis
    egress --- redis
    egress -->|arquivos| api
```

- O navegador fala com a **API** para tudo que é controle (login, salas, permissões, moderação,
  chat) e **direto com o LiveKit** para a mídia, com um token de curta duração emitido pela API.
- API e bot rodam **no mesmo processo**: compartilham as regras de permissão e o cache de voz do
  Discord.
- O frontend é substituível: o contrato do backend (REST, Socket.IO, OpenAPI em `/api/v1/docs`)
  está todo documentado em [`docs/backend/`](docs/backend/README.md).

Mais detalhes, fluxos e decisões: [arquitetura](docs/02-arquitetura.md).

## Stack

| Camada       | Tecnologia                                                              |
| ------------ | ----------------------------------------------------------------------- |
| Frontend     | React 19, TypeScript, Vite 6, Tailwind CSS 4, livekit-client, Socket.IO |
| Backend      | Node.js 22, TypeScript, Express 5, Socket.IO 4, discord.js 14, zod      |
| Banco        | MongoDB 7 (Mongoose)                                                    |
| Autenticação | Discord OAuth2 e sessão por cookie httpOnly                             |
| Mídia        | LiveKit (SFU, WebRTC), Coturn (TURN/STUN)                               |
| Gravação     | LiveKit Egress e Redis                                                  |
| Infra        | Docker numa VPS com Coolify; métricas Prometheus                        |
| Qualidade    | Vitest, Playwright, ESLint, Prettier e CI no GitHub Actions             |

Monorepo com npm workspaces:

```
apps/api         API REST, Socket.IO, bot do Discord, LiveKit, agendador, gravações
apps/web         o app e a landing page (mesmo código, dois builds)
packages/shared  tipos e schemas compartilhados
infra/           composes do Docker, Caddy, Prometheus e scripts
docs/            documentação do produto, do backend, do frontend e da infra
```

## Como rodar local

O modo dev roda o Screen inteiro com um **Discord de mentira** (pessoas fixas, bot e calls
simulados), sem precisar de bot, token ou servidor. As regras de salas, lives, reuniões e
moderação são as de verdade.

```bash
npm install
cp apps/api/.env.example apps/api/.env      # preencha COOKIE_SECRET e TOKEN_ENCRYPTION_KEY
docker compose -f infra/docker-compose.dev.yml up -d   # MongoDB + LiveKit
npm run dev:fake -w apps/api                # API na porta 3000
npm run dev -w apps/web                     # site na porta 5173
```

Passo a passo, pessoas de teste e testes de ponta a ponta: [desenvolvimento local](docs/desenvolvimento-local.md).

## Deploy

Em produção tudo roda em Docker numa VPS com **Coolify**, usando
`infra/coolify/docker-compose.yml`. A migração para Caddy com deploy pelo GitHub Actions já está
no código e fica para depois do lançamento ([ADR 001](docs/adr/001-lancar-no-coolify-migrar-depois.md)).

- [Infra e serviços](docs/infra/README.md)
- [Deploy no Coolify](docs/infra/deploy-coolify.md)
- [Migrar do Coolify para Caddy + Actions](docs/infra/migrar-do-coolify.md)

## Documentação

Tudo está em [`docs/`](docs/README.md):

- [Visão geral](docs/01-visao-geral.md): problema, casos de uso e escopo.
- [Arquitetura](docs/02-arquitetura.md): componentes, fluxos e decisões.
- [Backend](docs/backend/README.md): autenticação, permissões, API REST, eventos Socket.IO,
  modelo de dados, bot, LiveKit, segurança e testes.
- [Frontend](docs/frontend/README.md) e [design system](docs/design-system.md).
- [Contribuição](docs/05-contribuicao.md): padrões de código, commits e branches.
- [Changelog](CHANGELOG.md).

## Roadmap

As fases 0 a 10 do [roadmap](docs/03-roadmap.md) estão entregues: backend completo, bot, salas,
moderação, reuniões, painel de administração, gravação e a nova interface. A versão atual é a
`v0.3.1` ([changelog](CHANGELOG.md)).

Próximos passos:

- Executar o teste de carga na VPS (25 participantes, 5 transmitindo).
- Testar a gravação com um Egress real e a restauração do backup do MongoDB.
- Migrar o deploy do Coolify para Caddy + GitHub Actions.
- Evoluções: chat com histórico, reações, múltiplos servidores do Discord e notificações por DM.

## Licença e autor

Distribuído sob a licença [MIT](LICENSE).

Feito por **Will** ([@willradoux](https://github.com/willradoux)) para a comunidade
[Acelera DEV](https://aceleradev.com.br/).
