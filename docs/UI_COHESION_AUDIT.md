# Otherside UI — auditoria de coesão e critérios de evolução

> Proposta de implementação, 18/12/2026. Este documento não altera cânone, regras de Fabula Ultima nem automações. O layout existente em `LAYOUT_SPEC.md` permanece a fonte de autoridade para regiões da tela.

## Objetivo

A experiência de interface deve parecer um **produto único** para combate, viagem, masmorra, interlúdio e interação com NPCs. Novos recursos entram em regiões e padrões existentes, não criam controles flutuantes independentes.

## Auditoria inicial (código da versão 0.28.0)

- `styles/otherside.css` (~162 KB) concentra temas e regras históricas, com muitos tamanhos e cores literais; `styles/shell.css` (~13 KB) já estabelece cinco zonas, mas é uma camada posterior.
- `scripts/stage.mjs` (~100 KB) reúne renderização, eventos e estado do combate; `scripts/explore.mjs` (~76 KB) também combina responsabilidades. Refatorar sem testes de regressão pode quebrar fluxos.
- `styles/tokens.css` já existe, mas não governa todos os componentes: por exemplo, `.osc-cmd.is-open` define 40px enquanto `--fs-hot` define 36px; vários seletores de leitura continuam usando 12–15px apesar do piso pretendido para 1080p.
- A camada nova compartilha uma gramática (canto cortado, borda, paleta semântica, inclinação); a interface legada ainda usa variações de barras, botões, tamanhos e sombras.
- O `Stage` opera com um palco de referência 1280×720 escalado e a `Shell` mede a área livre da janela. Essa dualidade exige testes específicos em 1920×1080 e 2560×1600, além de zoom de navegador e barra lateral aberta.
- O módulo já tem `Shell.register`, `Shell.center`, `Shell.button` e fila de janelas. Reutilize-os em vez de criar uma segunda infraestrutura de overlays.

Esses pontos são achados de **análise estática**, não uma avaliação visual de uma sessão executando o Foundry.

## Hierarquia de áreas existente

1. **Faixa de modo**: modo, rodada, contexto de jornada. Uma única faixa.
2. **Contexto**: informações de leitura e progresso, sem misturar ações administrativas.
3. **Barra do mestre**: ferramentas operacionais restritas ao GM, agrupadas por modo.
4. **Centro**: um diálogo ou decisão modal por vez, com fila explícita.
5. **Aviso inferior**: próximo passo solicitado; não deve competir com os comandos de combate.
6. **Palco do combate**: retrato e ações do herói, grupo e oposição. Preservar centro do mapa.

## Especificação dos componentes

| Componente | Identidade estrutural | Estados mínimos |
| --- | --- | --- |
| Ação primária | `.osc-sb.is-main` | padrão, hover, focus-visible, disabled, carregando |
| Ação secundária | `.osc-sb` | padrão, hover, focus-visible, disabled |
| Seleção atual | `.osc-sb.is-on`, `.osc-tab.is-on` | selecionado; nunca depender só da cor |
| Encerramento | `.osc-sb.is-end` | confirmação clara, foco e indisponibilidade |
| Painel de leitura | `.osc-z2` e superfície `--sem-read` | vazio, carregado, erro |
| Ferramenta de mestre | `.osc-z3` e selo MESTRE | expandido, recolhido, indisponível |
| Janela central | `.osc-z4` + `Shell.center` | ativa, na fila, fechada |
| Aviso contextual | `.osc-z5` | informativo, requer ação, erro |

Novos elementos devem primeiro reutilizar componentes existentes. A criação de variantes exige justificativa de comportamento, não apenas tema.

## Decisões de implementação

- **Cores de significado** mantidas em todos os temas: PV, PM, risco, descoberta, aviso e mestre; acompanhadas de texto ou forma.
- **Cores de identidade** dependem do tema e do personagem ativo; não redefinem a semântica.
- **Um token de dimensão por finalidade:** tamanhos de leitura e comando devem vir de `tokens.css`. O palco escalado exige auditoria separada, porque px de projeto não correspondem diretamente a px físicos.
- **Estética glitch/neon** é um recurso de transição e evento, não de texto constante. O motivo narrativo ainda não foi confirmado como cânone.
- **Acessibilidade:** foco por teclado, contraste, alvos de clique, `prefers-reduced-motion` e feedback não exclusivamente cromático.
- **Desempenho:** evitar ler/reescrever a árvore inteira em cada atualização quando o conteúdo não mudou.

## Critérios de aceite da próxima HUD

1. Cada modo utiliza as mesmas cinco zonas; nenhum botão de jogo novo aparece sem área definida.
2. Botões equivalentes apresentam os mesmos estados e respostas.
3. A ação principal do momento é identificável sem sobrepor o mapa ou exigir procurar em várias bordas.
4. Com a sidebar aberta, o palco não invade a área do Foundry; testar ambos os tamanhos de tela documentados.
5. O jogador não recebe ferramentas exclusivas do mestre; transmissão não mostra painéis administrativos.
6. Informações principais continuam legíveis sob escala pessoal e redução de movimento.
7. Combate, votação de viagem, encontros, interlúdios e resultados continuam funcionando como antes.
8. `npm run check` passa; testes em Foundry v14 + projectfu 5.x são feitos antes de merge.

## Sequência recomendada

**Fase A — inventário e governança (esta branch):** documentar o legado, corrigir inconsistências pequenas e adicionar verificações automáticas de tokens/áreas.

**Fase B — componente por componente:** consolidar estilos de botão, cabeçalho, panelização, tipografia e feedback; comparar screenshots de mestre, jogador e transmissão.

**Fase C — fluxos:** revisar entrada/saída do combate, viagem, masmorra, NPC e descanso; priorizar informação à decisão conforme o contexto.

**Fase D — validação:** testar 1920×1080, 2560×1600, zoom e acessibilidade antes de alterar `main`.

## Referências de pesquisa (diretrizes, não assets incorporados)

- Brad Frost, *Atomic Design* — https://atomicdesign.bradfrost.com/chapter-2/
- Nielsen Norman Group, *Consistency and Standards* — https://www.nngroup.com/articles/consistency-and-standards/
- Nielsen Norman Group, *Progressive Disclosure* — https://www.nngroup.com/articles/progressive-disclosure/
- Nielsen Norman Group, *Principles of Visual Design* — https://www.nngroup.com/articles/principles-visual-design/
- Game Accessibility Guidelines — https://gameaccessibilityguidelines.com/
