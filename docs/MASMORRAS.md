# Masmorras por cenas (0.26.0)

Regras: Livro Básico p.110 (três estilos), p.111 (relógios de perigo), p.258–263 (funções, preparo, arquivo de masmorras), p.264 (recompensas).

## Entrar
- Hexágono com conteúdo do tipo Masmorra mostra ENTRAR · POR CENAS ou ENTRAR · INTERLÚDIO (se tiver uma cena ligada, ABRIR CENA continua valendo para a exploração detalhada).
- A masmorra sai de um modelo pelo terreno do hexágono (ruína, caverna, torre, esgoto, templo, mina; textos nossos em `scripts/features/dungeons/dungeon-tables.mjs`).
- Por cenas: 3 a 5 salas sorteadas (no máximo 2 combates, pelo menos 1) e o coração por último. Interlúdio: um obstáculo com teste em grupo e o coração.
- O coração tem um foco: antagonista, artefato ou informação (LB p.260). Antagonista gera combate difícil.
- Leitura nossa: dentro da masmorra não há teste de Viagem nem voto, e não passa dia; sair volta ao mesmo hexágono.

## Dentro
- Jogadores veem a fileira de salas (as não reveladas como ?), a sala atual e os relógios.
- Mestre: REVELAR PRÓXIMA SALA, CONCLUIR SALA, VOLTAR UMA SALA, VASCULHAR (teste em grupo), DESCANSAR AQUI (+1 em todos os relógios), relógios com −/+1 e novos de 4, 6 ou 8 seções, nota só do mestre por sala.
- Sala de obstáculo ou armadilha: teste em grupo, dano por nível, condição, PI (o mesmo painel do perigo da Viagem).
- Sala de combate: GERAR COMBATE DA MASMORRA usa as criaturas do lugar Masmorra e a cena de batalha de masmorra. Depois do combate o mapa volta com a masmorra aberta.
- Sala de tesouro: zênites, tabela e guia de recompensa (LB p.264).
- Relógio cheio avisa no chat. SAIR DA MASMORRA guarda o progresso; com todas as salas concluídas, o hexágono fica limpo.
