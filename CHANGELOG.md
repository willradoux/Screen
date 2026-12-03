# Changelog

Todas as mudanças relevantes do Screen ficam aqui.
Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).
Versionamento: [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.3.1] - 2026-12-03

### Corrigido

- Barra de cima do celular escurece junto com a gaveta aberta; o X continua por cima e fecha.
- Imagens do banner do início baixam uma de cada vez, em vez de três juntas.
- Banner do início e coluna do servidor usam a mesma busca das calls: mostram sempre o mesmo
  e a VPS recebe metade dos pedidos.
- Início não mostra "0 pessoas em call" quando as calls ainda não carregaram ou falharam.
- Aviso de opção depreciada do mongoose 9 enchendo o log da API.

### Segurança

- Dependências de produção atualizadas (cookie 2, express-rate-limit 8, mongoose 9, pino 10,
  pino-http 11, LiveKit e fontes).
- socket.io/engine.io e ws atualizados, fechando os alertas altos do `npm audit` de produção.

## [0.3.0] - 2026-12-03

### Adicionado

- Bloco de salas ativas na coluna do servidor, com quantas pessoas estão em cada sala.
- Aviso quando a call é aberta em outro aparelho com a mesma conta ("Você entrou nessa call em
  outro aparelho"), com o botão para trazer a call de volta, no lugar do "Conexão perdida".

### Corrigido

- Canais na mesma ordem do Discord.
- Coluna do servidor e início tentam de novo sozinhos quando a busca falha (2 s, 4 s, 8 s, com
  respeito ao `Retry-After`), em vez de ficar parados no erro até clicar em "Atualizar". A
  coluna avisa "Tentando de novo…" em vez de ficar em "Carregando…".
- Menu da pessoa abre e fecha no mesmo clique da foto.
- Cor da barra do navegador no tema Clássico (vinha como `undefined` ao recarregar a página).
- Banner do início começa sempre na primeira cena ao trocar de tema, e só baixa as outras depois.
- Botões do banner do início não colam mais na borda direita no celular.
- X da gaveta do celular fica por cima do fundo escuro e recebe o toque.
- Contraste do "Admin geral" no modo claro (4,21:1 para 6,9:1).
- Volume no menu da pessoa ("100%") não passa mais da borda do menu.
- Botão de tema relê o tema salvo ao abrir, em vez de mostrar o valor velho.

## [0.2.0] - 2026-11-30

### Adicionado

- Nova interface no estilo Discord: barra de ícones das seções, coluna do servidor Acelera DEV
  com as calls de voz e quem está em cada uma, próximas reuniões e atalho para a administração.
- Início com cabeçalho de boas-vindas (gente em call, salas ao vivo, próxima reunião) e dicas da
  chamada.
- Ilustrações em pixel art por tema no cabeçalho do início.
- Checklist de deploy no Coolify (`docs/infra/deploy-coolify.md`) e ADR 001, que registra a
  decisão de lançar no Coolify agora e migrar para Caddy + GitHub Actions depois.
- Raio-x da arquitetura e da infra batendo com o código.

### Alterado

- Gaveta do celular separa a navegação do servidor, e a onda de quem fala ganha contraste no tema
  claro. As animações novas desligam com `data-motion='off'` e `prefers-reduced-motion`.
- No Coolify, o `/` leva à LP em `/sobre` (não há container da LP nesse compose); a explicação
  e o `TRUST_PROXY` estão documentados.
- O compose do Coolify volta a ser o oficial do lançamento.

### Corrigido

- A API recusa, em produção, os segredos de exemplo do `.env.example`.

## [0.1.0]

Estado de `db3cb68` (publicado no GitHub).

- Login com Discord, lives ligadas à voz, reuniões agendadas, moderação, painel de administração,
  gravações, efeitos, mãos levantadas, QR e PWA.
- Endereços `/dashboard` (salas) e `/call/<sala>` (chamada), com a LP no `/`. O link antigo
  `/r/<sala>` continua funcionando.
- Chat da sala com enquete fixada, modo lento, indicador de digitação e lixeira; no modo live a
  plateia espera 5 s para mandar mensagem.
- Admins gerais (`OWNER_IDS`) moderam qualquer pessoa e controlam o chat.
- Palco para reuniões grandes (até 500 pessoas por sala), fixar várias câmeras e telas, tela
  cheia com miniaturas, som por pessoa, redução de ruído e menu da pessoa no palco.
- Temas que mudam a estética inteira e a LP em forma de TV com controle remoto.
- `/screen` no Discord para qualquer membro.
- Modo de desenvolvimento com Discord de mentira (`npm run dev:fake`) e testes de ponta a ponta
  com Playwright (`npm run e2e`).
- Infra preparada para depois do lançamento (ainda não em uso): compose com Caddy, LP em
  container próprio e deploy pelo GitHub Actions com imagens no GHCR.

[Não lançado]: https://github.com/willradoux/Screen/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/willradoux/Screen/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/willradoux/Screen/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/willradoux/Screen/releases/tag/v0.1.0
