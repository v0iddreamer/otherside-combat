# Layout da tela (LAYOUT_SPEC)

Reconstrução aprovada pelo Luan em 18/12/2026. Base teórica e análise: doc "Otherside: base teórica da HUD"
(https://claude.ai/artifact/MEXaNLGB1ZsnvoL2vHxviW). Mockups validados: canvas "Mapa de zonas"
(https://claude.ai/artifact/JqsQ6vm4CgZ4RSVsdHMaSM).

## As cinco zonas

Tudo o que o Otherside desenha mora numa destas zonas. Nada fica por cima da interface do Foundry: a casca
(`scripts/features/shell/shell.mjs`) mede a barra de ferramentas, a navegação de cenas, a barra lateral e a
hotbar e grava as bordas em `--sh-l`, `--sh-r`, `--sh-t`, `--sh-b` no `#osc-root`.

| Zona | Onde | O que mostra | Quem vê | Como entra |
| --- | --- | --- | --- | --- |
| 1 Faixa de modo | alto, centro | modo, rodada, dia e período; abas de modo | todos (abas: só o mestre) | `Shell.register(id, { strip })` |
| 2 Contexto | alto, esquerda | o que o modo precisa que se leia (hexágono, teste de Viagem, diário, relógios) | só o mestre na exploração | classe `.osc-z2` |
| 3 Barra do mestre | direita | ações do modo + "mesa" (+ HERÓIS, TESTE P/ TODOS, ⚙ AJUSTES); no combate, o painel da criatura da vez | só o mestre | `Shell.register(id, { gm })`; `Shell.slot()` |
| 4 Janela central | centro | perigo, descoberta, encontro, masmorra, interlúdio, Estudar, teste pedido | quem a janela serve | classe `.osc-z4` + `Shell.center(chave, el, aberta)` |
| 5 Aviso | embaixo, centro | a única coisa que a pessoa precisa fazer agora (votar, mapa travado) | todos | classe `.osc-z5` |

Fora das zonas, só o palco do combate (escalado, `#osc-stage`): inimigos no alto ao centro, grupo embaixo à
direita, retrato e comandos embaixo à esquerda (só na vez do herói), e o resultado com APLICAR acima do grupo.

## Regras

1. **Uma janela central por vez.** A segunda entra na fila (`data-queued`) e aparece "+N NA FILA".
2. **Densidade por papel.** Jogador e transmissão veem a exploração quase vazia (mapa, voto, janela). O painel de
   contexto e a barra do mestre são só do mestre.
3. **Hotbar some no combate** (`hideFoundry`): ninguém da mesa usa. **Chat recolhe no combate** (`chatCombat`,
   por pessoa) e volta ao fim; o resultado de cada ação traz o botão APLICAR (`resultPanel`).
4. **Telas do Luan:** 2560×1600 (16:10) e 1920×1080 (16:9). Zonas presas às bordas, nunca a posições fixas; a
   sobra de altura do 16:10 fica para o mapa.
5. **Camadas:** só os seis valores de `styles/tokens.css` (`--z-world` … `--z-overlay`).

## Medidas (a 1080p)

- Texto: 20 / 28 / 44 px (`--fs-1/2/3`) e 36 px só no comando aberto. Piso de 18 px.
- Unidade de espaço: 8 px. Moldura: canto cortado de 8 px, borda de 2 px.
- Inclinação: 6° em ação, 12° na seleção atual, 0° em leitura.
