# Comportamento (INTERACTION_GUIDELINES)

Como a tela reage. Vale para todo código novo de HUD (18/12/2026).

## Botões

| Tipo | Aparência | Uso |
| --- | --- | --- |
| normal | borda ciano, fundo escuro | qualquer ação |
| principal (`is-main`) | borda grossa e texto na cor de destaque; enche ao passar o mouse | a ação mais provável do momento (ROLAR VIAGEM, APLICAR) |
| selecionado (`is-on`) | sólido na cor de destaque | o único sólido da tela: a escolha atual |
| encerrar (`is-end`) | dourado | ENCERRAR TURNO, ENCERRAR INTERLÚDIO |
| só o mestre | borda violeta tracejada + selo MESTRE | tudo que o jogador nunca vê |
| indisponível | cinza, no mesmo lugar | nunca some: a pessoa aprende onde as coisas ficam |

Escolha é sempre botão ou contador. `select` e `input` do navegador só em formulários de preparo (editor, EXP).

## Cor

- Na vez de um herói, a cor dele colore moldura, retrato e comando. Fora da vez, a cor do tema.
- Cores de sentido fixas: vida rosa, mana azul, perigo laranja, descoberta lima, aviso amarelo, mestre violeta.
- Cor nunca sozinha: sempre com texto (CRISE, ACERTO, ERROU) ou forma.

## Movimento

- Cor: 200 ms. Deslocamento: 100–500 ms. Nada pisca parado.
- Glitch RGB só em momentos: começo da vez, crítico, troca de modo, janela abrindo. Nunca em texto de leitura.
- `prefers-reduced-motion` e "Reduzir efeitos" desligam transições e encurtam cut-ins.

## Fluxos

- **Janela central:** abre no centro, fecha sozinha ao resolver; se chegar outra, ela espera na fila.
- **Resultado com APLICAR:** depois de cada ataque, magia ou item, o mestre e quem agiu veem um botão por alvo.
  O botão aperta o mesmo botão do FU no chat (a regra continua no sistema). Shift ignora resistências, como no FU.
  Some ao aplicar tudo ou em 40 s. VER NO CHAT abre a barra lateral.
- **Chat no combate:** recolhe ao começar, abre ao terminar (só se foi o Otherside que recolheu).
