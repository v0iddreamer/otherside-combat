/**
 * 0.25.0 — Tabelas do gerador de personagens (NPC). Texto todo nosso; nada copiado dos livros.
 * Cada lista é sorteada de forma independente; o mestre pode fixar qualquer personagem.
 */

export const FIRST = [
  'Alda', 'Bento', 'Cira', 'Doran', 'Elma', 'Fausto', 'Gaia', 'Heron', 'Ilsa', 'Jaro',
  'Kael', 'Lia', 'Mirela', 'Nuno', 'Odete', 'Pio', 'Quira', 'Rui', 'Selene', 'Tobias',
  'Úrsula', 'Vasco', 'Wena', 'Ximena', 'Yago', 'Zélia', 'Amaro', 'Brisa', 'Caetano', 'Dália',
  'Estevão', 'Flora', 'Gaspar', 'Helena', 'Inácio', 'Joana', 'Lauro', 'Marta', 'Nara', 'Otto',
  'Petra', 'Raul', 'Sabá', 'Tainá', 'Valdo', 'Zora', 'Anselmo', 'Celeste', 'Duarte', 'Iara',
];

export const EPITHET = [
  'do Moinho', 'Mão-Leve', 'da Ponte Velha', 'Olho-de-Corvo', 'Cinzento', 'da Colina', 'Meia-Lua',
  'Pé-de-Vento', 'do Poço', 'Ferrugem', 'Sete-Vidas', 'da Bruma', 'Barba-Rala', 'do Sino',
  'Voz-Mansa', 'Fogaréu', 'da Encruzilhada', 'Dente-de-Ouro', 'Andorinha', 'do Outro Lado',
];

/** Funções por nível de assentamento (cumulativo: um nível usa as listas dele e as de baixo). */
export const ROLES = {
  0: ['eremita', 'viajante perdido', 'saqueador de ruínas', 'peregrino', 'pastor de passagem', 'sobrevivente'],
  1: ['guarda do posto', 'mercador ambulante', 'caçador', 'barqueiro', 'cuidadora do posto', 'cartógrafa'],
  2: ['estalajadeiro', 'ferreira', 'curandeiro', 'ancião da aldeia', 'moleiro', 'criança curiosa', 'sacerdotisa local'],
  3: ['capitã da guarda', 'alquimista', 'mestre da guilda', 'bardo', 'contrabandista', 'escriba', 'joalheiro'],
  4: ['nobre', 'magistrado', 'erudita da academia', 'chefe do submundo', 'armeiro real', 'mercadora rica', 'espiã'],
  5: ['conselheiro da coroa', 'alto sacerdote', 'general', 'embaixadora estrangeira', 'arquimago da corte', 'herdeira'],
};

export const TRAITS = [
  'fala baixo e olha nos olhos', 'ri alto de tudo', 'coleciona objetos estranhos', 'nunca tira as luvas',
  'conta histórias sem fim', 'desconfia de magia', 'tem uma cicatriz que não explica', 'cantarola sem perceber',
  'é educado demais', 'mastiga raízes o dia todo', 'anota tudo num caderno', 'tem um animal sempre por perto',
  'veste roupas finas e gastas', 'mente mal', 'responde pergunta com pergunta', 'é supersticioso',
  'cheira a fumaça', 'fala com as plantas', 'tem pressa para tudo', 'esquece nomes', 'é muito alto e curvado',
  'usa um amuleto que brilha às vezes', 'fala outra língua quando se irrita', 'sorri só com a boca',
];

export const WANTS = [
  'quer que alguém leve uma carta para longe', 'procura um parente sumido', 'quer vingar uma ofensa antiga',
  'precisa pagar uma dívida antes da lua cheia', 'quer sair daqui de qualquer jeito', 'busca um ingrediente raro',
  'quer provar o próprio valor', 'protege um segredo da família', 'quer um aprendiz', 'quer que a estrada volte a ser segura',
  'quer recuperar algo roubado', 'busca notícias de uma guerra distante', 'quer comprar barato e vender caro',
  'quer que o grupo resolva um problema sem fazer barulho', 'quer ser lembrado numa canção', 'procura um lugar das lendas',
  'quer descobrir de onde vêm os sonhos estranhos', 'quer casar alguém da família por interesse',
  'quer expulsar uma criatura que ronda o lugar', 'quer achar um mapa perdido',
];

/** Atitude inicial diante do grupo. */
export const ATTITUDES = [
  { id: 'friendly', label: 'amigável' },
  { id: 'neutral', label: 'neutro' },
  { id: 'wary', label: 'desconfiado' },
  { id: 'hostile', label: 'hostil' },
];
export const ATTITUDE_WEIGHT = [3, 4, 2, 1];

/** Segredos: só o mestre vê. */
export const SECRETS = [
  'trabalha para quem os heróis enfrentam', 'é de outra terra e fugiu de lá', 'viu algo que não devia e tem medo',
  'esconde um objeto mágico em casa', 'deve favores a uma organização perigosa', 'é parente de alguém importante',
  'já foi aventureiro e largou tudo', 'roubou a identidade de outra pessoa', 'sabe o caminho de uma masmorra próxima',
  'está doente e não conta a ninguém', 'ouve uma voz do Outro Lado', 'causou o problema que o lugar enfrenta',
  'vende informação para os dois lados', 'guarda o diário de um herói antigo', 'é um espírito preso a este lugar',
  'tem um pacto com uma criatura', 'esconde um fugitivo', 'conhece o ponto fraco de um vilão',
  'foi expulso de uma ordem religiosa', 'tem um mapa que leva a um tesouro, mas está incompleto',
];
