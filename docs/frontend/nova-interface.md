# Nova interface do Screen (estilo Discord, com a cara do Screen)

Documento de passagem para quem continuar este trabalho. A parte 1 já está no código e
testada; as partes 2 a 5 são o que falta. Arquitetura geral do front: [arquitetura.md](arquitetura.md).

## A ideia

Deixar o Screen com cara de produto premium e mais funcional, com o layout do Discord
(barra de ícones | coluna do servidor | conteúdo | painel), **sem perder a essência**: o Screen
é a extensão das calls do servidor **Acelera DEV**. Tudo o que aparece na coluna do servidor vem
do Discord de verdade (calls de voz, quem está nelas, reuniões).

- Marca visual: **a onda** (barrinhas de som, `shared/ui/Wave.tsx`). Mexe onde tem gente/voz.
- Estética: mistura Spotify + Apple (portfólio do Will) + synthwave + AbacatePay. Fundo preto fixo
  (claro: `#F6F7F4`); o tema muda só os componentes. Títulos em Fustat, corpo em Inter Tight.
- Animações: o padrão "saindo de dentro" (a peça cresce do próprio botão com mola, como o cartão
  da conta, a barra da chamada e o `shared/ui/Popover.tsx`). Nada de mudar de forma no meio.
- Referência visual: layout de 4 colunas (rail de ícones, canais, conteúdo, painel lateral).

## Parte 1: feita (commit `07d5726`)

```
┌──┬──────────────┬─────────────────────────────────────┐
│◉ │ ACELERA DEV  │  Salas                              │
│▶ │ ● 2 em call  │  ┌ cabeçalho com ondas ───────────┐ │
│📅│ Calls de voz │  │ Boa noite, Will.               │ │
│? │  ıll geral 2 │  │ 2 em call · 1 ao vivo · em 6d  │ │
│  │    Will      │  │ [Entrar em call-geral] Como usar│ │
│▦ │    Beto      │  └────────────────────────────────┘ │
│  │  ···· estudos│  Ao vivo agora / Agendadas (cards)  │
│  │ Próx. reuniões│ Dicas rápidas (3 cards → /guia)    │
│  │ Administração│                                     │
│  │ [conta ···]  │                                     │
└──┴──────────────┴─────────────────────────────────────┘
```

| Peça | Arquivo | O que faz |
|---|---|---|
| Barra de ícones | `app/Layout.tsx` (`RailLink`, `.hub-rail`) | Logo, Salas (`/dashboard`), Reuniões, Guia, Painel (staff). Tracinho do Discord na seção aberta, nome em balão (`data-tip`). Só no computador (≥ 900 px). |
| Coluna do servidor | `app/shell/ServerColumn.tsx` | Marca do Acelera, "N pessoas em call agora", bloco "Salas ativas · N" no topo (só calls com sala do Screen aberta: onda, nome e "● X na sala", que leva à sala), calls de voz (na ordem do Discord, vinda da API; onda, avatares até 5 + "+N", selo "ao vivo" que leva à sala) e as 3 próximas reuniões. Embaixo continuam a Administração e o cartão da conta. |
| Dados da coluna | `app/shell/useLobby.ts` | `GET /calls` e `GET /meetings?status=SCHEDULED&limit=3`, a cada 20 s, só com a aba à vista. Não roda nos testes. |
| Onda | `shared/ui/Wave.tsx` | 4 barrinhas; `active` anima. Parada com animações desligadas. |
| Cabeçalho do início | `features/rooms/HomeHero.tsx` (`HomeHero`) | Saudação pela hora, gente em call, salas ao vivo, quanto falta para a próxima reunião, atalho para entrar (ou "Ver reuniões"), ondas SVG no fundo. |
| Dicas | `features/rooms/HomeHero.tsx` (`HomeTips`) | 3 cards que levam ao Guia. |
| Estilos | `styles/shell.css` (importado em `main.tsx`, depois de `premium.css`) | Rail, coluna, onda, cabeçalho, dicas. |
| Testes | `app/shell/shell.test.tsx` | Coluna (calls, membros, "+N", reuniões, link ao vivo) e cabeçalho. |

Celular: a barra de ícones some; as seções ("Navegar", `.hub-nav-mobile`) e a coluna do
servidor ficam na gaveta.

### Endereços (já valem)

`/` é a LP (container próprio em produção), `/dashboard` é o início de quem está logado,
`/call/<sala>` é a chamada e `/r/<sala>` (link antigo) redireciona. Use `HOME` e `roomPath()`
de `shared/lib/paths.ts`, nunca o caminho escrito à mão.

## Parte 2: página de cada call (a maior)

Cada canal de voz ganha uma página (ex.: `/canal/<voiceChannelId>`), aberta ao clicar no canal na
coluna do servidor. Conteúdo: linha do tempo da call, com
- sessões (abriu/fechou, duração, quem participou);
- links e trechos de código que passaram no chat;
- gravações da call (o admin já tem `/admin/gravacoes`);
- notas fixadas;
- botão grande "Entrar" quando está ao vivo.

**Precisa de backend** (mudança de API, combinar com o Will antes):
- "Eventos da sala num lugar só": uma coleção `room_events` no Mongo (entrou, saiu, abriu,
  encerrou, compartilhou tela, link no chat, gravação pronta) e um endpoint
  `GET /channels/:id/timeline` paginado. Hoje cada coisa anda por um caminho
  (`modules/rooms/presence.ts`, `realtime/chat.ts`, `modules/rooms/media-session.ts`).
- O chat hoje é efêmero (some quando a sala fecha) por decisão do produto. Guardar links do chat
  é uma mudança de regra: perguntar ao Will.
- A API roda numa instância só, com estado em memória (`docs/backend/estrutura-do-projeto.md`).
  Eventos novos vão para o Mongo, não para a memória.

## Parte 3: painel da direita no início

Em telas largas (≥ 1280 px), uma 4ª coluna no `/dashboard`: quem está em call em todo o servidor
(avatares agrupados por call), atividade recente (precisa da parte 2) e atalhos. Pode usar os
dados do `useLobby` (já carregados no Layout); passar por contexto em vez de buscar de novo.

## Parte 4: comunidade

- Perfil: horas em call, sequência de dias, conquistas ("primeira live", "100 h de estudo").
  Precisa de agregação no backend (há `modules/stats`).
- Salas de foco (pomodoro coletivo): a onda "respira" no ritmo do timer.
- Ctrl+K: busca rápida (salas, pessoas, páginas, configurações).
- Reações ao vivo na chamada (emoji subindo na tela de quem apresenta).

## Parte 5: logo

O bichinho (`shared/ui/LiveLogo.tsx`) continua como mascote (app instalado, carregamento,
stickers). A marca principal fica mais madura: proposta é mostrar 3 direções ao Will antes de
mudar (ex.: nome desenhado com uma onda no lugar de uma letra; uma tela com uma onda dentro).
Favicon e ícones do app (`public/`) ainda são do estilo antigo.

## Regras para quem continuar

- **Regra de negócio não muda sem o Will pedir.** Partes 2 e 4 mexem na API: confirmar antes.
- Siga a arquitetura: `shared/` não importa de `features/` nem de `app/`; `features/` não importa
  de `app/` (o ESLint barra). Peças da casca ficam em `app/shell/`.
- Contraste: o e2e `apps/web/e2e/contrast.spec.ts` confere todo texto em todos os temas, no escuro
  e no claro. Texto sobre a cor do tema usa `--on-accent`; no claro, destaque como texto usa `--ink`.
- Sem bordinhas/contornos coloridos; painéis se separam pela cor do fundo.
- Toda animação desliga com `data-motion='off'` e `prefers-reduced-motion`.
- Testes antes do commit: `npm run lint`, `npm run format:check`, `npm test`, `npm run build` e
  `npm run e2e -w apps/web` (precisa do ambiente dev: `docs/desenvolvimento-local.md`).
- Textos em pt-BR, diretos. Commits só com o Will pedindo; push só com o ok dele.
