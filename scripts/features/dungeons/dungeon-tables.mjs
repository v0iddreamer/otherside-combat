/**
 * 0.26.0 — Masmorras-modelo (o "arquivo de masmorras" do LB p.261), com texto todo nosso.
 * Cada tema tem salas por tipo, relógios de perigo sugeridos (LB p.111: 4 urgente, 6 provável, 8 lento)
 * e focos possíveis (LB p.260: antagonista, artefato ou informação).
 *
 * Tipos de sala: passagem (narrativa), obstaculo (teste em grupo), armadilha (teste + dano),
 * combate (encontro gerado ou ligado), tesouro (recompensa), foco (o coração da masmorra).
 */

export const ROOM_KINDS = {
  passagem: { label: 'Passagem', icon: '⋯' },
  obstaculo: { label: 'Obstáculo', icon: '▲' },
  armadilha: { label: 'Armadilha', icon: '✶' },
  combate: { label: 'Combate', icon: '⚔' },
  tesouro: { label: 'Tesouro', icon: '◆' },
  foco: { label: 'Coração', icon: '◉' },
};

/** Proporção de tipos sorteados para as salas do meio (o foco é sempre a última). */
export const KIND_WEIGHTS = { passagem: 2, obstaculo: 3, armadilha: 2, combate: 3, tesouro: 2 };

export const THEMES = {
  ruina: {
    label: 'Ruína esquecida',
    terrains: ['ruina', 'campo', 'colina', 'deserto', 'estrada'],
    rooms: {
      passagem: ['Salão de colunas tombadas: o teto deixa passar uma luz cinza.', 'Corredor de afrescos apagados; alguém riscou nomes por cima.', 'Escadaria que desce em espiral, cheia de raízes.'],
      obstaculo: ['Um desabamento fecha o caminho; é preciso escalar ou abrir passagem.', 'Uma porta selada com um mecanismo de discos.', 'Uma fenda larga no chão, sem ponte.'],
      armadilha: ['Placas soltas no piso disparam lâminas das paredes.', 'Poeira antiga que, mexida, vira uma nuvem que queima os olhos.', 'Estátuas que giram e empurram para um poço.'],
      combate: ['Saqueadores acampados entre os escombros.', 'Guardiões de pedra que ainda cumprem a última ordem.', 'Criaturas que fizeram ninho no antigo salão.'],
      tesouro: ['Um cofre meio enterrado sob o altar.', 'Os pertences de um aventureiro que não voltou.', 'Uma sala de oferendas que ninguém saqueou.'],
    },
    clocks: [['Desabamento', 8], ['Saqueadores voltam', 6], ['Alerta geral', 4]],
    focus: {
      antagonista: 'Quem comanda os saqueadores espera no antigo trono.',
      artefato: 'Um selo real que prova quem governava esta terra.',
      'informação': 'Uma inscrição que conta por que a cidade caiu.',
    },
  },
  caverna: {
    label: 'Caverna profunda',
    terrains: ['montanha', 'colina', 'gelo', 'bosque'],
    rooms: {
      passagem: ['Galeria de estalactites que pingam no escuro.', 'Um lago subterrâneo, parado como vidro.', 'Túnel estreito que obriga a andar de lado.'],
      obstaculo: ['Um rio subterrâneo corta o caminho com força.', 'Paredão liso que sobe até uma abertura.', 'Fungos que soltam esporos quando alguém passa.'],
      armadilha: ['Teto instável que cede com barulho.', 'Gás que se acumula nas partes baixas.', 'Gelo fino sobre água escura.'],
      combate: ['Feras que caçam pelo som.', 'Um enxame que mora nas rachaduras.', 'Algo grande que dorme no salão maior.'],
      tesouro: ['Veios de cristal que valem uma fortuna.', 'Uma bolsa presa entre as pedras, de outro viajante.', 'Um ninho com objetos brilhantes juntados por alguma criatura.'],
    },
    clocks: [['A criatura acorda', 6], ['Água subindo', 8], ['Desmoronamento', 6]],
    focus: {
      antagonista: 'A fera que manda no lugar guarda o salão mais fundo.',
      artefato: 'Um cristal que pulsa no ritmo de um coração.',
      'informação': 'Pinturas antigas que mostram um caminho para outra região.',
    },
  },
  torre: {
    label: 'Torre de magia',
    terrains: ['campo', 'colina', 'floresta', 'gelo', 'ruina'],
    rooms: {
      passagem: ['Biblioteca com livros que mudam de lugar sozinhos.', 'Escada que parece subir mais do que a torre tem.', 'Observatório com um mapa de estrelas que não são deste céu.'],
      obstaculo: ['Uma barreira mágica que só cede a quem responder a uma charada.', 'Uma sala sem gravidade.', 'Portas que levam sempre de volta à mesma sala.'],
      armadilha: ['Runas no chão que explodem em fogo frio.', 'Um espelho que suga o calor de quem olha.', 'Livros que mordem.'],
      combate: ['Construtos de vigia acordam.', 'Familiares abandonados e famintos.', 'Um experimento que escapou do frasco.'],
      tesouro: ['Um armário de reagentes raros.', 'O cajado de um aprendiz, ainda carregado.', 'Anotações que valem muito para um mago.'],
    },
    clocks: [['Sobrecarga arcana', 6], ['Os construtos despertam', 4], ['A torre se fecha', 8]],
    focus: {
      antagonista: 'O mago que vive aqui não quer visitas.',
      artefato: 'O foco arcano que mantém a torre de pé.',
      'informação': 'O diário do mago com a verdade sobre um vilão.',
    },
  },
  esgoto: {
    label: 'Esgotos e catacumbas',
    terrains: ['assentamento', 'rio', 'pantano', 'estrada'],
    rooms: {
      passagem: ['Canal largo com passarelas de pedra escorregadia.', 'Ossuário com crânios arrumados em padrões.', 'Cruzamento de túneis; um deles tem marcas recentes.'],
      obstaculo: ['Grade enferrujada que precisa ser arrancada.', 'Corrente forte de água suja.', 'Um labirinto de canos onde é fácil se perder.'],
      armadilha: ['Bolsões de gás que pegam fogo com a tocha.', 'Comportas que se abrem sem aviso.', 'Lama que prende os pés.'],
      combate: ['Contrabandistas que não querem testemunhas.', 'Mortos que não descansam.', 'Ratos do tamanho de cães.'],
      tesouro: ['Carga de contrabando escondida.', 'Uma cripta de família rica.', 'Moedas perdidas que a água juntou num canto.'],
    },
    clocks: [['A guarda da cidade desce', 6], ['Maré de esgoto', 4], ['Os mortos se levantam', 8]],
    focus: {
      antagonista: 'O chefe do submundo tem o esconderijo aqui embaixo.',
      artefato: 'A chave que abre o cofre da cidade.',
      'informação': 'Provas de uma conspiração lá em cima.',
    },
  },
  templo: {
    label: 'Templo perdido',
    terrains: ['floresta', 'pantano', 'deserto', 'bosque', 'mar'],
    rooms: {
      passagem: ['Nave coberta de trepadeiras floridas.', 'Claustro com um jardim que cresceu sem ninguém.', 'Capela com velas que acendem quando alguém entra.'],
      obstaculo: ['Uma prova de fé: uma ponte que só aparece para quem anda sem olhar.', 'Um enigma escrito em três línguas.', 'Portas que pedem uma oferenda.'],
      armadilha: ['Dardos com veneno de planta.', 'Um piso que afunda e enche de areia.', 'Uma bênção ao contrário que enfraquece quem passa.'],
      combate: ['Guardiões sagrados que confundem os heróis com profanadores.', 'Um culto que tomou o templo.', 'Espíritos presos ao altar.'],
      tesouro: ['Relicário com ofertas de séculos.', 'Um sino de prata que acalma feras.', 'Vestes cerimoniais bordadas a ouro.'],
    },
    clocks: [['O ritual se completa', 6], ['O culto percebe', 4], ['A floresta engole o templo', 8]],
    focus: {
      antagonista: 'O líder do culto conduz o ritual no altar.',
      artefato: 'A relíquia que o templo foi construído para guardar.',
      'informação': 'Uma profecia que fala de um dos heróis.',
    },
  },
  mina: {
    label: 'Mina abandonada',
    terrains: ['montanha', 'colina', 'deserto'],
    rooms: {
      passagem: ['Trilhos que somem no escuro.', 'Alojamento dos mineiros, com mesas postas há anos.', 'Poço de elevador com a corda rompida.'],
      obstaculo: ['Um carrinho desgovernado bloqueia o túnel.', 'Escoras podres que precisam ser reforçadas.', 'Galeria inundada até a cintura.'],
      armadilha: ['Explosivos esquecidos e instáveis.', 'Desabamento ao tocar nas paredes.', 'Ar ruim que faz desmaiar.'],
      combate: ['O que os mineiros acordaram cavando fundo demais.', 'Bandidos que usam a mina de esconderijo.', 'Golens de minério.'],
      tesouro: ['Um veio de metal raro.', 'O cofre do capataz.', 'Ferramentas de qualidade que valem bom dinheiro.'],
    },
    clocks: [['Desabamento', 6], ['Ar acabando', 8], ['O que está lá embaixo sobe', 6]],
    focus: {
      antagonista: 'A coisa que fez os mineiros fugirem.',
      artefato: 'O minério que mudou quem tocou nele.',
      'informação': 'O registro do último dia da mina.',
    },
  },
};

export const DEFAULT_THEME = 'ruina';
