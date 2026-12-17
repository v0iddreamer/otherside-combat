/**
 * Tabelas de referência do mestre para a Viagem (d20).
 * Resumos com palavras nossas das sugestões do Guia do Mestre de Fabula Ultima
 * (Gerador de Perigos p.24-25, Gerador de Descobertas p.26-27). Uso pessoal.
 */

/** @type {{title: string, text: string}[]} */
export const HAZARDS = [
  { title: "Fenômeno mágico", text: "Uma distorção mágica muda a paisagem e pode trazer elementais hostis. Teste em grupo para atravessar; quem falhar sofre dano fraco do tipo ligado ao fenômeno (Resistência ajuda)." },
  { title: "Transporte quebrado", text: "O veículo ou montaria do grupo para de funcionar (se voava, precisa pousar). Saídas: projeto, ritual ou peças numa aldeia próxima, que tem seus próprios problemas antes de ajudar." },
  { title: "O vilão avança", text: "Cena de mestre mostrando o vilão ganhando terreno. Marque 2 seções num relógio dele." },
  { title: "Roubo", text: "Um item importante da história é levado por um animal, ladrão ou espião do vilão. Correr atrás pode render um novo aliado." },
  { title: "Fauna e flora hostis", text: "Criaturas ou plantas da região atacam. O grupo pode lutar ou tentar acalmá-las." },
  { title: "Bloqueio na estrada", text: "Um posto impede a passagem. Pede dinheiro, autorização ou ligação com uma ordem militar ou religiosa." },
  { title: "Assombração", text: "Névoa e uma aparição que assombra o lugar (navio fantasma é o clássico). O grupo consegue dar paz a esses espíritos?" },
  { title: "Infestação", text: "Musgo mágico, insetos, esporos de ferrugem ou parecido atacam os suprimentos. Sem solução (ex.: teste em grupo), cada PJ perde 3 PI." },
  { title: "Patrulha inimiga", text: "Uma patrulha vê os PJs e começa uma perseguição para capturá-los." },
  { title: "Veneno", text: "Um espião ou bicho envenena um PJ sorteado. A condição só sai com uma cura de verdade: projeto, ritual ou NPC capaz." },
  { title: "Posição revelada", text: "Alguém entregou onde o grupo está. Um vilão menor aparece para dar uma lição neles." },
  { title: "Montarias em pânico", text: "Os animais se recusam a andar. O que os assustou: monstro ou espírito?" },
  { title: "Pedido de socorro", text: "Um NPC foge de algo muito perigoso. Ajudar pode render boa recompensa ou um aliado temporário." },
  { title: "Caçadores de recompensa", text: "Um bando de caçadores está no rastro dos PJs e não desiste. Em conflito, são duros." },
  { title: "Teste da arma nova", text: "Um desvio leva o grupo até onde um vilão testa sua arma nova, de tecnologia militar a monstro biomecânico gigante." },
  { title: "Campo de batalha antigo", text: "Constructos e mortos-vivos ainda cumprem a última ordem que receberam e atacam quem passa." },
  { title: "Criatura caprichosa", text: "Um PJ sorteado vê uma criatura mágica poderosa. Ela prende o grupo com magia e só solta depois que passarem por provas \"simples\" que não são nada simples." },
  { title: "Vila atacada", text: "Um assentamento perto está sob ataque. Ajudar ou seguir o objetivo? As duas escolhas trazem consequências." },
  { title: "Região corrompida", text: "Um monstro gigantesco e muito perigoso ronda a área. O objetivo é fugir dele, não vencer." },
  { title: "Aliado abusivo", text: "Uma força que deveria ser aliada dos PJs maltrata a população local. Como o grupo reage?" },
];

/** @type {{title: string, text: string}[]} */
export const DISCOVERIES = [
  { title: "Mina abandonada", text: "Escavação deixada para trás com materiais para projetos e rituais, e o protótipo estranho de um inventor (uma arma rara)." },
  { title: "Fonte do rio das almas", text: "Oásis ou lagoa onde o rio das almas corre livre. Bom lugar para rituais de ritualismo ou espiritualismo e visões do passado." },
  { title: "Mercador andarilho", text: "Um comerciante com a montaria lotada de mercadorias, vendendo com 20% de desconto." },
  { title: "Passagem antiga", text: "Canal, aqueduto ou túnel que liga dois pontos separados por um obstáculo natural. Um desabamento revela uma caverna com restos de uma cidade lendária." },
  { title: "Admirador", text: "Alguém que admira o grupo ou um PJ insiste em ajudar ou em dar um item raro." },
  { title: "Monstro entediado", text: "Um monstro sábio guarda a região. Uma boa história contada pelo grupo rende informações e talvez feitiços para quimeristas." },
  { title: "Estalagem da lutadora", text: "Estalagem grande e segura para descansar. A dona, ex-combatente, aposta que nenhum PJ a vence numa luta." },
  { title: "Montaria ou veículo perdido", text: "Uma montaria largada ou veículo abandonado, maltratado, que volta a servir com cuidado." },
  { title: "Rebeldes novatos", text: "Um grupo rebelde liderado pela filha de um nobre local. Ajudar pode gerar aliança ou itens raros." },
  { title: "Ruína escondida", text: "Entre galhos ou névoa aparece uma ruína perigosa com a resposta de um mistério antigo e um tesouro, talvez um Arcano." },
  { title: "Ferreiro recluso", text: "Numa aldeia isolada, um ferreiro aplica características de qualquer custo (LB p.269) em armas, armaduras e escudos. As de 1.000 z ou mais pedem ingredientes raros." },
  { title: "Caravana amiga", text: "Artistas ou mercadores seguem para uma cidade dominada por um vilão e topam ajudar os PJs a entrar escondidos." },
  { title: "Bruxa da torre", text: "Uma bruxa isolada que não se mete na região, mas oferece ingredientes, informação e pouso a quem a visita." },
  { title: "Aeronave caída", text: "Destroços antigos onde uma criatura fez ninho, guardando materiais estranhos e equipamento raro." },
  { title: "Fadas guardiãs", text: "Fadas elementais protegem um bosque ou cânion. Tratadas com respeito, escoltam o grupo: sem teste de Viagem no dia seguinte." },
  { title: "Cartógrafa", text: "Uma cartógrafa vende informações da região por um preço baixo. Pode virar encontro recorrente." },
  { title: "Comunidade de constructos", text: "Constructos pacíficos que se consertam e catam peças. Têm itens raros sem uso e vendem de bom grado." },
  { title: "Espírito do guerreiro", text: "O fantasma rabugento de um guerreiro ermitão dá um item raro ou um Arcano ao PJ que provar seu valor." },
  { title: "Velho conhecido", text: "Um mentor ou professor de um PJ que traz informação útil ou acompanha o grupo por um tempo." },
  { title: "Visitantes de longe", text: "Pessoas de uma cidade submersa ou voadora, reservadas e gentis. Contam como chegaram, mas dificilmente entram na missão." },
];

/** Lembrete de regra mostrado ao mestre junto da sugestão (LB p.108, Guia p.18). */
export const HAZARD_RULE = 'Evitável com teste em grupo ou série de testes (conflito só às vezes). Consequência: dano, condição, perda de PI ou de item. Não force luta inevitável num grupo já fraco.';
export const DISCOVERY_RULE = 'Algo útil para a história ou para o grupo. Ajuste ao que os heróis precisam agora.';

export function ideaTable(kind) {
  return kind === 'perigo' ? HAZARDS : DISCOVERIES;
}
