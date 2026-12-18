import { MODULE_ID, setting } from './util.mjs';

export const THEMES = {
  otherside: 'Otherside: azul pintado, neon rosa, borda pixel, glitch RGB',
  neonnoir: 'Neon Noir: preto, ciano, magenta e lima, letras condensadas',
  classic: 'Clássico: moldura pixel verde, sem rotação, sem glitch',
  fantasy: 'Alta Fantasia: dourado e pergaminho, serifa',
  synthwave: 'Synthwave: pôr do sol roxo, laranja e rosa, letras largas',
  crystal: 'Cristal: vidro translúcido, azul gelo e lilás',
  terminal: 'Terminal: verde fósforo, tela de computador antigo',
  sakura: 'Sakura: rosa suave e branco, letra pixel arredondada',
  blood: 'Sangue: preto e vermelho, clima de vilão',
  mono: 'Monocromático: preto e branco, alto contraste',
};

export function registerSettings(onChange) {
  const world = (key, name, hint, type, def, extra = {}) =>
    game.settings.register(MODULE_ID, key, { name, hint, scope: 'world', config: true, type, default: def, onChange, ...extra });
  const client = (key, name, hint, type, def, extra = {}) =>
    game.settings.register(MODULE_ID, key, { name, hint, scope: 'client', config: true, type, default: def, onChange, ...extra });

  world('enabled', 'Ativar a interface de combate', 'Desligue para voltar ao Foundry puro sem desinstalar.', Boolean, true);
  world('theme', 'Tema', 'O mestre escolhe o tema da mesa. Cada jogador pode trocar só na tela dele pelo botão 🎨 PERSONALIZAR.', String, 'otherside', { choices: THEMES });
  world('intensity', 'Intensidade dos efeitos', 'Cinemático: tudo ligado (bom para luta de chefe). Mesa: cut-in completo só na primeira vez de cada um no combate, depois faixa curta; faixa de habilidade só para magia e habilidade; glitch mais raro. Mínimo: só faixas curtas de turno e números de dano/cura.', String, 'table', {
    choices: { cinematic: 'Cinemático', table: 'Mesa (recomendado)', minimal: 'Mínimo' },
  });
  world('cutIns', 'Cut-ins de turno', 'Aparecem em todas as telas quando um turno começa.', String, 'all', {
    choices: { all: 'Todos (heróis, vilões e campeões; soldados com faixa curta)', big: 'Só heróis, vilões e campeões', heroes: 'Só heróis', off: 'Desligados' },
  });
  world('cutInVillain', 'Cut-in grande do vilão/campeão', 'Com vários turnos por rodada, o grande pode aparecer só no primeiro.', String, 'first', {
    choices: { first: 'Grande no primeiro turno da rodada, faixa curta nos outros', every: 'Grande em todos os turnos' },
  });
  world('critArt', 'Arte de crítico e fumble', 'Tela cheia por ~1 s em todas as telas quando um teste do combate sai crítico ou fumble.', Boolean, true);
  world('glitch', 'Efeito glitch', 'Tremidas RGB nos títulos e no cut-in.', Boolean, true);
  world('hideTah', 'Esconder o Token Action HUD em combate', 'A interface já tem todos os comandos de combate.', Boolean, true);
  world('hideFoundry', 'Esconder barra de macros e lista de jogadores em combate', 'Deixa o canto de baixo livre para o busto e os cards.', Boolean, true);
  world('resultPanel', 'Resultado com APLICAR', 'Depois de cada ataque, magia ou item, o mestre e quem agiu veem o resultado em cima do grupo, com um botão por alvo que aplica o dano, a cura ou o efeito (o mesmo botão do chat). Assim o chat pode ficar recolhido no combate.', Boolean, true);
  client('chatCombat', 'Recolher o chat no combate (só para você)', 'Quando o combate começa, a barra lateral (chat) recolhe; quando ele acaba, abre de novo. O resultado de cada ação aparece na tela com o botão APLICAR.', Boolean, true);
  world('skillBand', 'Faixa da habilidade usada', 'Ao usar ataque, habilidade, magia ou item em combate, mostra uma faixa com o ícone e o nome para todos.', Boolean, true);
  world('heroColors', 'Cor de cada herói na vez dele', 'Cada herói pode ter uma cor (clique direito no card → Cor do personagem). Na vez dele, a interface toda troca para essa cor; fora dela, volta ao tema da mesa.', Boolean, true);
  world('foeFocus', 'Vez das criaturas em destaque', 'Na vez de uma criatura, o mapa e a interface ficam em cinza, menos a criatura da vez, o painel dela e os alvos.', Boolean, true);
  world('glowTurn', 'Brilho glitch na criatura da vez', 'Troca o marcador circular de turno do Foundry por um brilho glitch em volta do token.', Boolean, true);
  world('drawSkipLast', 'Sorteio de alvo: pular o último atacado', 'Na vez da criatura, o sorteio evita repetir o herói que ela atacou por último (se houver outro).', Boolean, true);
  world('hideFoundryTarget', 'Esconder marcações do Foundry nos tokens', 'Tira as setas de alvo e a borda laranja de token selecionado; fica só a marcação do Otherside.', Boolean, true);
  world('hideFoundryNumbers', 'Esconder números de dano/cura do Foundry', 'Em combate, tira o texto grande que sobe do token (ex.: "15 hp"); ficam só os números do Otherside.', Boolean, true);
  world('tokenLabels', 'Nome e barra embaixo dos tokens', 'Mostra o nome, a patente e (para o mestre) a barra de vida embaixo de cada criatura no mapa. Desligado por padrão para não quebrar a imersão.', Boolean, false);
  world('autoFrame', 'Enquadrar retratos automaticamente', 'Corta a sobra transparente em volta da arte (ex.: arte de token) para o personagem ocupar o quadro do retrato. Desligue para usar a imagem como está.', Boolean, true);
  world('battleScreens', 'Telas de ENCONTRO e VITÓRIA/DERROTA', 'Abertura com glitch quando o combate começa e tela de resultado com os destaques da luta quando ele termina.', Boolean, true);
  world('scanCard', 'Ficha do inimigo ao Estudar', 'Depois de um Estudar, todos veem um cartão com o que o resultado revelou (PV, afinidades, traços, ataques).', Boolean, true);
  client('sfxVolume', 'Volume dos sons da interface (só para você)', 'Sons de menu, confirmar, cancelar, cut-ins e telas de combate. 0 desliga.', Number, 50, { range: { min: 0, max: 100, step: 5 } });
  client('streamMode', 'Modo transmissão (só para este computador)', 'Para o computador que vai para o OBS: esconde toda a interface do Foundry e os botões de ferramenta, aumenta o texto pequeno e engrossa as texturas finas. Para sair: clique duplo no canto de cima à esquerda da tela.', Boolean, false);
  client('bigText', 'Texto grande nos menus e cards (só para você)', 'Menus, descrições, condições e cards dos heróis com letra maior. Desligue para o tamanho compacto.', Boolean, true);
  client('attackSpeed', 'Velocidade dos ataques (%)', 'Quanto menor, mais lento. 55% é o padrão. 100% mantém a duração original dos golpes.', Number, 55, { range: { min: 30, max: 100, step: 5 } });
  client('reduceFx', 'Reduzir efeitos (só para você)', 'Cut-ins mais curtos, sem tremidas nem flashes. Também liga sozinho se o sistema pedir menos movimento.', Boolean, false);
  client('showCutIns', 'Mostrar cut-ins (só para você)', 'Desligue se preferir não ver os cut-ins nesta tela.', Boolean, true);
  // personalização de cada pessoa (0.18.0): só neste computador, pelo painel 🎨 PERSONALIZAR
  game.settings.register(MODULE_ID, 'personal', { scope: 'client', config: false, type: Object, default: {}, onChange });
  // 0.21.0: cópia da personalização do mestre, usada pela tela do usuário Transmissão
  game.settings.register(MODULE_ID, 'gmPersonal', { scope: 'world', config: false, type: Object, default: {}, onChange });
  world('foeIdle', 'Tokens dos inimigos animados', 'Durante o combate, os tokens das criaturas respiram de leve, avançam um pouco na vez delas e tremem ao levar dano. Só o desenho mexe; a posição no mapa não muda.', Boolean, true);
  world('streamFollowsGm', 'Transmissão usa a personalização do mestre', 'A tela do usuário Transmissão (OBS) copia o tema, as cores e as fontes que o mestre escolheu em PERSONALIZAR.', Boolean, true);
  game.settings.register(MODULE_ID, 'layout', { scope: 'client', config: false, type: Object, default: {}, onChange });
  // revisão de arquitetura (17/12): erros tolerados aparecem no console só com isto ligado
  client('debug', 'Modo depuração (só para você)', 'Mostra no console (F12) os erros pequenos que o módulo tolera sem parar. Ligue só quando for mandar um print para correção.', Boolean, false);

  client('uiScale', 'Tamanho da interface (só para você)', 'Ajuste fino do tamanho, em %.', Number, 100, { range: { min: 70, max: 140, step: 5 } });
}

export const reduceFx = () => {
  try {
    if (game.settings.get(MODULE_ID, 'reduceFx')) return true;
  } catch (_e) {
    /* antes do registro */
  }
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
};

export function attackRate(percent = setting('attackSpeed')) {
  return Math.max(30, Math.min(100, Number(percent) || 55)) / 100;
}
