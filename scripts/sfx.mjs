/**
 * Sons da interface (0.19.0), todos sintetizados aqui (sem arquivos de áudio).
 * Volume por pessoa (setting client sfxVolume) vezes o volume de interface do Foundry.
 */
import { MODULE_ID, isStreamUser } from './util.mjs';
import { quiet } from './core/log.mjs';

let ctx = null;
let master = null;
let lastHover = 0;

function vol() {
  let v = 0.5;
  try {
    v = (Number(game.settings.get(MODULE_ID, isStreamUser() ? 'streamVolume' : 'sfxVolume')) || 0) / 100;
  } catch (err) {
    quiet('sfx: antes do registro', err);
  }
  let ui = 1;
  try {
    ui = Number(game.settings.get('core', 'globalInterfaceVolume'));
    if (!Number.isFinite(ui)) ui = 1;
  } catch (_e) {
    ui = 1;
  }
  return v * ui;
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  master.gain.value = vol() * 0.6;
  return ctx;
}

function tone(freq, { at = 0, dur = 0.08, type = 'square', gain = 0.25, to = null, attack = 0.004 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise({ at = 0, dur = 0.3, from = 400, to = 4000, gain = 0.3, q = 1.2 } = {}) {
  const t = ctx.currentTime + at;
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const SOUNDS = {
  hover: () => tone(1900, { dur: 0.03, gain: 0.08 }),
  confirm: () => {
    tone(880, { dur: 0.06, gain: 0.18 });
    tone(1320, { at: 0.05, dur: 0.09, gain: 0.18 });
  },
  cancel: () => {
    tone(700, { dur: 0.06, gain: 0.16 });
    tone(440, { at: 0.05, dur: 0.1, gain: 0.16 });
  },
  turn: () => {
    noise({ dur: 0.35, from: 300, to: 5000, gain: 0.25 });
    tone(523, { at: 0.18, dur: 0.18, type: 'sawtooth', gain: 0.12 });
    tone(784, { at: 0.18, dur: 0.22, type: 'sawtooth', gain: 0.1 });
    tone(1046, { at: 0.24, dur: 0.3, type: 'triangle', gain: 0.14 });
  },
  foe: () => {
    noise({ dur: 0.4, from: 3000, to: 200, gain: 0.3 });
    tone(110, { at: 0.12, dur: 0.45, type: 'sawtooth', gain: 0.2, to: 82 });
    tone(155, { at: 0.12, dur: 0.45, type: 'sawtooth', gain: 0.12, to: 116 });
  },
  short: () => noise({ dur: 0.22, from: 600, to: 4000, gain: 0.18 }),
  skill: () => {
    noise({ dur: 0.2, from: 1000, to: 6000, gain: 0.15 });
    tone(660, { at: 0.06, dur: 0.12, type: 'triangle', gain: 0.12 });
  },
  crit: () => {
    noise({ dur: 0.18, from: 5000, to: 500, gain: 0.4, q: 0.7 });
    tone(196, { dur: 0.5, type: 'sawtooth', gain: 0.2, to: 98 });
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, { at: 0.12 + i * 0.05, dur: 0.18, type: 'square', gain: 0.1 }));
  },
  fumble: () => {
    tone(392, { dur: 0.16, type: 'square', gain: 0.14, to: 370 });
    tone(330, { at: 0.16, dur: 0.16, type: 'square', gain: 0.14, to: 311 });
    tone(262, { at: 0.32, dur: 0.4, type: 'square', gain: 0.14, to: 196 });
  },
  encounter: () => {
    for (let i = 0; i < 6; i++) noise({ at: i * 0.07, dur: 0.06, from: 800 + i * 600, to: 3000 + i * 600, gain: 0.25, q: 4 });
    tone(55, { at: 0.42, dur: 0.9, type: 'sawtooth', gain: 0.28, to: 41 });
    tone(110, { at: 0.42, dur: 0.7, type: 'square', gain: 0.12, to: 82 });
    noise({ at: 0.42, dur: 0.6, from: 4000, to: 150, gain: 0.35, q: 0.6 });
  },
  victory: () => {
    // arpejo curto e original, acorde final aberto
    const seq = [523, 659, 784, 1046, 784, 1046];
    seq.forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.12, type: 'square', gain: 0.12 }));
    [523, 784, 1046, 1318].forEach((f) => tone(f, { at: 0.7, dur: 0.9, type: 'triangle', gain: 0.1 }));
  },
  defeat: () => {
    [392, 349, 311, 262].forEach((f, i) => tone(f, { at: i * 0.22, dur: 0.3, type: 'triangle', gain: 0.14 }));
    tone(131, { at: 0.9, dur: 1.2, type: 'sawtooth', gain: 0.12, to: 98 });
  },
  scan: () => {
    tone(1200, { dur: 0.5, type: 'sine', gain: 0.1, to: 2400 });
    [0.1, 0.2, 0.3].forEach((at) => tone(2600, { at, dur: 0.03, gain: 0.08 }));
    tone(1760, { at: 0.5, dur: 0.15, type: 'triangle', gain: 0.14 });
  },
};

export function sfx(name) {
  try {
    if (vol() <= 0) return;
    if (name === 'hover') {
      const now = performance.now();
      if (now - lastHover < 45) return;
      lastHover = now;
    }
    if (!audio()) return;
    SOUNDS[name]?.();
  } catch (err) {
    quiet('sfx: som nunca quebra a interface', err);
  }
}

/** Sons de passar o mouse e clicar nos comandos do palco. */
export function bindUiSounds(root) {
  const HOVER = '.osc-cmd, .osc-sub .osc-row, .osc-trow, .osc-tool, .osc-gm-in button, .osc-card.is-ready, .osc-wagir, .osc-ctx button';
  let lastEl = null;
  root.addEventListener('pointerover', (ev) => {
    const el = ev.target.closest?.(HOVER);
    if (!el || el === lastEl) return;
    lastEl = el;
    sfx('hover');
  });
  root.addEventListener('pointerout', (ev) => {
    if (!ev.relatedTarget || !ev.target.closest?.(HOVER)?.contains(ev.relatedTarget)) lastEl = null;
  });
  root.addEventListener(
    'click',
    (ev) => {
      const b = ev.target.closest?.('button, .osc-card.is-ready, [data-act]');
      if (!b) return;
      const act = `${b.dataset.act ?? ''} ${b.dataset.a ?? ''} ${b.className ?? ''}`;
      sfx(/cancel|close|back|voltar|clear|limpar|x-btn|is-close/i.test(act) || /^[×✕]$/.test(b.textContent.trim()) ? 'cancel' : 'confirm');
    },
    true,
  );
}
