# Arquitetura do Otherside (regras de trabalho)

Revisão de 17/12/2026. Diagnóstico completo e plano em fases:
https://claude.ai/artifact/YCGTRDwMPhZjiELX7ZVeR5

## Camadas (de cima para baixo; cada uma só chama a de baixo)

1. `scripts/main.mjs`: único ponto de entrada (init, setup, ready).
2. `scripts/features/<nome>/`: combate (HUD), exploração, transmissão, personalizar. Cada uma liga e desliga sozinha.
3. `scripts/state/`: estado do combate, calculado uma vez por mudança.
4. `scripts/core/`: configurações, mensagens (socket + `CONFIG.queries`), remendos, log, diagnóstico.
5. `scripts/bridges/`: Foundry v14, Fabula Ultima (`fu.mjs`), Azure + Sequencer. Único lugar que conhece código alheio.

A mudança para essas pastas é feita por fases. Arquivo que ainda não mudou de lugar segue valendo onde está.

## Estado da reorganização

- Fase 0 (checagem + diagnóstico) e fase 1 (uma linha só, `main`): feitas.
- Fase 2 (núcleo), 0.23.5: `core/bus.mjs` (um ouvinte de socket, lista de tipos, `isActiveGM`), `core/patches.mjs` (`wrap`/`wrapGetter` com registro), `core/log.mjs` (`quiet`/`fail`, setting client `debug`). Falta: configurações da Exploração e da Transmissão ainda registradas nos arquivos delas; gravações de jogador via `CONFIG.queries`.
- Fases 3 e 4: a fazer.

## Regras

1. Só as pontes falam com código alheio (`projectfu.*`, `Sequencer`, nomes internos do Foundry).
2. Todo remendo em código alheio mora num arquivo só, confere se o alvo existe e avisa quando não existe. Nunca trocar funções do próprio Foundry como `Hooks.callAll`.
3. Uma mensagem, um dono: um ouvinte de socket só. O que grava em documento é pedido ao mestre ativo (`game.users.activeGM`), que grava só a chave que mudou. Nunca apagar e regravar uma flag inteira.
4. Cada parte da HUD desenha só o que é dela, só quando o dado dela mudou.
5. Esperar por evento, não por relógio: `setTimeout` só para duração de efeito visual.
6. Nenhum `catch` vazio: o erro vai para o log com o nome da parte.
7. Flags com versão (`v: 1`) e migração no `ready` do mestre quando o formato muda.
8. Janelas novas são `ApplicationV2` / `DialogV2`. A HUD de combate continua HTML próprio.
9. Todo recurso alheio novo ganha uma linha em `scripts/core/diagnostics.mjs`.

## Fluxo

- Tudo passa pela `main`, um PR por assunto. A release sai sozinha da `main` quando a versão do `module.json` muda.
- `npm run check` (lint + conferência do module.json, imports e configurações) roda em todo PR e antes de cada release.
- No Foundry: `game.modules.get('otherside-combat').api.diagnose()` mostra o que não bate com a instalação.
