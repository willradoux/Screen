# ADR 001: lançar no Coolify agora, migrar para Caddy + GitHub Actions depois

- **Status:** aceita
- **Data:** 28/11/2026
- **Quem decidiu:** Will

## Contexto

O repositório tem duas receitas de produção:

- `infra/coolify/docker-compose.yml`: o Coolify clona o repositório, monta as imagens na VPS e
  faz HTTPS e roteamento com o Traefik dele. É o que já foi usado na VPS.
- `infra/docker-compose.yml` + `.github/workflows/deploy.yml`: Caddy na frente, imagens montadas
  no GitHub Actions e guardadas no GHCR, e a VPS só baixa e recria o que mudou. Está pronto no
  código, mas nunca rodou: faltam as Variables e os Secrets no GitHub, e a troca
  ([infra/migrar-do-coolify.md](../infra/migrar-do-coolify.md)) deixa o site fora do ar por 15 a
  30 minutos.

A comunidade precisa do Screen no ar com a interface nova. A VPS é pequena (1 vCPU, 4 GB) e o
Coolify consome parte dela.

## Decisão

Lançar a `v0.2.0` **no Coolify**, com `infra/coolify/docker-compose.yml`. Migrar para Caddy +
GitHub Actions **depois do lançamento**, junto com a blindagem da VPS, num horário sem live e
com o ok do Will.

Em resumo: pôr no ar logo com o que já funciona, organizar depois.

## Consequências

- O compose do Coolify volta a ser o oficial e precisa acompanhar o código. Mudança de serviço,
  variável ou porta vale **para os dois composes** até a migração.
- O container `landing` não existe no Coolify. O que aparece no `/` para quem chega deslogado
  precisa estar resolvido antes do lançamento (ponto em aberto 1 de
  [02-arquitetura.md](../02-arquitetura.md)).
- O workflow Deploy continua no repositório e pula sozinho. Não configurar as Variables
  `APP_DOMAIN` e `API_DOMAIN` no GitHub antes da migração: com elas, ele passa a montar e
  publicar imagens no GHCR a cada push (e, com o Secret `VPS_HOST`, a mexer na VPS).
- O Coolify segue ocupando CPU e memória da VPS. A capacidade medida no lançamento vale para essa
  configuração e muda depois da migração.
- O deploy é pelo Coolify (Redeploy ou auto-deploy por webhook), montando as imagens na VPS: um
  deploy é mais lento e gasta CPU da própria VPS. Evitar deploy durante live.

## Quando revisar

Depois que a `v0.2.0` estiver estável em produção. A migração segue
[infra/migrar-do-coolify.md](../infra/migrar-do-coolify.md).
