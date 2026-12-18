# OtherSide HUD 2.0 — contrato de desenvolvimento

Base: 0.28.0, commit 94921c3fdd9602aacbb52da44589965875c4351a. Foundry 14 / projectfu 5.0.1 (compatibilidade declarada). Branch experimental independente do PR #10. Não alterar versão ou publicar release nesta fase.

## Inventário inicial
| Área | Implementação a preservar | Verificação |
|---|---|---|
| Combate | stage.mjs, fu.mjs, battle-stats.mjs, scan.mjs | alternância, comandos, alvos, recursos, estudo, resultados |
| Exploração | explore.mjs, explore-travel.mjs, explore-tables.mjs | mapa, períodos, perigo, viagem, diário |
| Encontros | features/encounters, features/travel-events | geração, decisões, consequências |
| Masmorras | features/dungeons | áreas, eventos e progresso |
| NPCs e assentamentos | features/npcs, features/settlements | geração e interação |
| Interlúdio | features/interlude | descanso, laços, experiência |
| Apresentação | cutin, battle-bg, art-fit, foe-focus, foe-idle, sfx, azure-bridge | transições, retratos, efeitos e integração |
| Personalização | settings, personal, hero-color, frame-editor, broadcast | configurações existentes, escala, temas, OBS |
| Infraestrutura | main, core/bus, core/patches, core/diagnostics, sync | eventos, permissões, integração e diagnóstico |
| Shell | features/shell/shell.mjs e results.mjs | zonas, janelas, resultados e chat |

Inventário de arquivos confirmado; cobertura de comportamentos ainda depende de leitura integral e testes.

## Evidências e hipóteses
- Capturas fornecidas: recorte vertical de rótulos, cards fora da tela, sobreposição com chat e comandos, retratos ausentes, barras com números sobrepostos, diálogo nativo destoante.
- results.mjs renderiza botão para toda linha não concluída, inclusive result=miss. Não concluir que aplicar dano incorreto é permitido pelo sistema: verificar fu.mjs e pipeline do ProjectFU antes de mudar regra.
- main.mjs inicializa Stage, Explore e Interlude no mesmo root. Shell e palco precisam de contrato geométrico único.
- settings.mjs registra dez temas: otherside, neonnoir, classic, fantasy, synthwave, crystal, terminal, sakura, blood, mono. Preservar identificadores e preferências; migrar aparência sem alterar geometria por tema.

## Arquitetura proposta (não implementada)
Uma camada de apresentação opt-in, com adaptadores para o estado existente, componentes sem regras de jogo e tokens semânticos. Reutilizar bus, Shell e pontes quando adequados; não duplicar socket nem cálculos. Permissões devem continuar verificadas na execução, não apenas na visibilidade. Separar superfícies GM, jogador e transmissão. Não expor informações ocultas de inimigos ou mapas.

## Etapas e gates
1. Inventário detalhado de eventos, flags, permissões, configurações e ações. Mapear regressões.
2. Três direções artísticas comparáveis; aprovação autoral antes de fixar tema.
3. Protótipo independente com fixtures fictícias, navegação por contexto e perfis. Sem executar ações reais.
4. Componentes compartilhados e integração opt-in, com retorno ao legado.
5. Migração incremental de combate, exploração, interlúdio, masmorras, NPCs e demais fluxos existentes.
6. Migração dos dez temas e validação de configurações pessoais.
7. Testes e revisão antes de merge.

## Critérios de aceite
- Sem overflow ou sobreposição involuntária em 1920x1080 e 2560x1600, sidebar aberta/fechada, escala 70–140%; ampliar matriz conforme telas reais.
- Textos longos em português sem corte; retrato ausente com fallback; recursos rotulados; foco visível e movimento reduzido.
- Mesmas ações, permissões e efeitos mecânicos antes/depois; resultados multi-alvo, acerto, erro, crítico, falha crítica, cura e efeitos verificados no sistema.
- Preservar chat, hotbar, preferências, modo transmissão e retorno ao Foundry nativo.
- npm run check e testes visuais/funcionais no Foundry; registrar evidências, não apenas checklist.
- Sem merge automático.

## Estado
Inventário inicial e contrato registrados. Auditoria integral, protótipo, aprovação artística, implementação e testes pendentes. Não houve alteração no código executável.
