# Gerador de encontros (Modo Exploração)

Regras que o gerador segue. Fonte entre parênteses. "Leitura nossa" = o livro não diz, decidimos aqui.

## Quando aparece
- Hexágono com conteúdo **Combate** sem fichas e sem cena: o card já abre com um encontro sorteado.
- Teste de Viagem deu **perigo** num hexágono sem conteúdo: botão GERAR COMBATE (perigo nem sempre é luta, LB p.108).
- O mestre vê o encontro antes e pode trocar a dificuldade, sortear de novo, usar a lista da masmorra ou LUTAR.

## Nível
- Nível do grupo = maior nível entre os PJs do grupo do mapa (LB p.293).
- Nível das criaturas = nível do grupo arredondado **para cima** de 5 em 5, entre 5 e 60. Abaixo do grupo o inimigo é "muito fraco"; até 5 acima é "ameaça apropriada" (LB p.293). O Bestiário evita 5+ acima em grupos com dificuldade (Bestiário p.12).

## Quantidade
- Em soldados: fácil = PJs − 1, normal = PJs, difícil = PJs + 1, no mínimo 1 (LB p.294).
- Elite vale 2 soldados; campeão vale quantos substitui (LB p.294-295). Esse total é também o número de turnos inimigos por rodada.
- Fácil não sorteia elites. Elites e campeões 2 têm peso menor que soldados (leitura nossa).
- Campeões 3+ e vilões não entram no sorteio: são chefes feitos para a história (Bestiário p.82).
- No máximo 3 tipos de criatura e 3 iguais por encontro (leitura nossa).
- Dificuldade padrão pelo dado do hexágono: d6/d8 fácil, d10/d12 normal, d20 difícil (leitura nossa). LB p.292: o grupo aguenta 3 fáceis, 2 normais ou 1 difícil antes de descansar.

## Escala
- A ficha usada é uma cópia no mundo, pasta "Otherside · Encontros", nome "Criatura · nv X". Reaproveitada quando a mesma criatura sai no mesmo nível. O compêndio não muda.
- O projectfu recalcula a cópia ao mudar o nível, se a ficha tem função (brute, hunter, mage, saboteur, sentinel, support): atributos pela função (degraus 20/40/60), precisão e magia +1 a cada 10 níveis, dano +5 a cada 20, PV (VIG×5 + nível×2) e PM (VON×5 + nível), multiplicados pela patente. É a mesma tabela do Bestiário p.80-81.
- Não automático: habilidades. O Bestiário pede +1 característica comum a cada 10 níveis (resistências, imunidade, feitiço, regra especial ou +10 PV, p.81). O card mostra esse lembrete em cada criatura.
- Fichas com função "custom" não escalam: só entram se o nível delas já estiver a até 5 do alvo.
- Atenção: ao escalar, o projectfu troca os atributos pela tabela da função. Assassin Bee e Giant Mosquito (saboteur com atributos próprios) perdem a distribuição original.

## Onde cada criatura vive
- Rascunho para o compêndio da Azure em `scripts/features/encounters/habitats.mjs` (terrenos, mais comum à noite, aparece em masmorra).
- À noite (noite e madrugada), criaturas noturnas têm peso 2; de dia, 0,6.
- O mestre ajusta cada lugar no editor do mapa, botão CRIATURAS: desmarca quem não aparece e arrasta fichas próprias ou de outros compêndios.

## Cena da luta
- CENAS DE BATALHA no editor: uma cena de dia e outra de noite por terreno e para a masmorra. Sem cena da noite, usa a do dia. O formato antigo (uma cena por terreno) continua valendo.

## Perigo (card do mestre)
- Teste em grupo do próprio FU: o mestre escolhe o líder e clica PEDIR; abre a janela do sistema (atributos, ND, ND dos apoios = 10). Apoios rolam pelo chat; +1 por apoio bem-sucedido e o Laço mais forte (LB p.50). O card lê o resultado no chat: crítico passa, falha crítica falha, senão total ≥ ND.
- Consequências para quem está marcado (padrão: todos, o teste em grupo vale para todos): dano fraco/forte/intenso pelo nível (LB p.108) com tipo e Afinidade (vulnerável ×2, resistente ½, imune 0, absorção cura), condição, perda de PI. Cada ação deixa um resumo no chat. O mestre sempre decide se aplica.

## Descoberta (card do mestre)
- Referência LB p.264: recompensa média por sessão e valor máximo de item pelo maior nível e número de PJs. Achado pequeno ≈ ¼ da média (leitura nossa; o livro deixa o valor com o mestre).
- Zênites vão para o fundo do grupo (ator party); sem ele, divididos entre os heróis.
- Rolar tabela: tabelas do mundo e as da Azure (Salvage, Opportunities, Trap…). Ganhos com @GAIN são clicados na mensagem do chat.
- DESCANSAR AQUI: para descobertas que são lugar seguro (estalagem, fadas…); avança para a manhã como o descanso normal.
