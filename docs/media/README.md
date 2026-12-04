# Mídia do README

Imagens e GIF usados no [README](../../README.md) da raiz (e `lp.png`, extra para divulgação).

| Arquivo       | O que mostra                                                                                         | Tamanho        |
| ------------- | ---------------------------------------------------------------------------------------------------- | -------------- |
| `hero.gif`    | O fluxo principal: apresentação (`/sobre`) → início com as calls ativas → entrada na sala → chat.     | 900×506, ~15 s |
| `sala.png`    | A sala com uma tela compartilhada em destaque, as câmeras, a barra de controles e o chat aberto.      | 1440×900       |
| `inicio.png`  | O início logado: coluna do servidor com as calls, quem está em cada uma e as próximas reuniões.       | 1440×900       |
| `celular.png` | A sala aberta no celular, em pé (390×844, tela 2x).                                                   | 780×1688       |
| `admin.png`   | O painel de administração: estatísticas dos últimos 30 dias.                                          | 1440×900       |
| `lp.png`      | A apresentação (`/sobre`), canal 1. Não aparece no README.                                            | 1440×900       |

Como foram geradas:

- Site no modo dev (`vite`) com a API, o LiveKit e o Socket.IO trocados por dublês no Playwright
  (`page.route` para a API; sala e chat de mentira no navegador). Ninguém real aparece: as pessoas
  (Ana Souza, Bruno Lima, Carla Dias...), as câmeras (desenhos com as iniciais) e a tela
  compartilhada são inventadas.
- Tema escuro padrão em todas as imagens; PNGs com até 1600 px de largura.
- O GIF sai de uma gravação de tela do navegador (screencast) convertida com o ffmpeg.
- Na apresentação, só o canal 1 entra nas imagens: os outros canais mostram apelidos de gente do
  servidor.
