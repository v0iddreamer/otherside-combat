/**
 * Checagem do módulo sem abrir o Foundry. Roda em todo PR e antes de cada release.
 * Confere: module.json (campos, versão, links), arquivos que ele lista, imports entre scripts,
 * chaves de configuração repetidas e notas da versão no README.
 * Uso: npm run check
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const errors = [];
const fail = (msg) => errors.push(msg);

// ---------------------------------------------------------------- module.json
const mod = JSON.parse(readFileSync(join(ROOT, 'module.json'), 'utf8'));
for (const k of ['id', 'title', 'version', 'compatibility', 'esmodules', 'manifest', 'download']) if (!mod[k]) fail(`module.json sem "${k}"`);
if (mod.id !== 'otherside-combat') fail(`module.json: id "${mod.id}" (esperado otherside-combat)`);
if (!/^\d+\.\d+\.\d+$/.test(mod.version ?? '')) fail(`module.json: versão "${mod.version}" fora do formato X.Y.Z`);
if (!String(mod.download ?? '').includes(`/releases/download/v${mod.version}/`)) fail(`module.json: download não aponta para v${mod.version}`);
if (!String(mod.manifest ?? '').endsWith('/releases/latest/download/module.json')) fail('module.json: manifest deve ser releases/latest/download/module.json');
if (mod.socket !== true) fail('module.json: "socket": true é obrigatório (espectador, mapa, transmissão)');
if (!mod.relationships?.systems?.some((s) => s.id === 'projectfu')) fail('module.json: falta a dependência do sistema projectfu');
for (const f of [...(mod.esmodules ?? []), ...(mod.styles ?? [])]) if (!existsSync(join(ROOT, f))) fail(`module.json lista ${f}, que não existe`);

// ---------------------------------------------------------------- imports
const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const scripts = walk(join(ROOT, 'scripts')).filter((f) => f.endsWith('.mjs'));
const reached = new Set();
const visit = (file) => {
  if (reached.has(file)) return;
  reached.add(file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = resolve(dirname(file), m[1]);
    if (!existsSync(target)) fail(`${relative(ROOT, file)} importa ${m[1]}, que não existe`);
    else visit(target);
  }
};
for (const f of mod.esmodules ?? []) if (existsSync(join(ROOT, f))) visit(join(ROOT, f));
for (const f of scripts) if (!reached.has(f)) fail(`${relative(ROOT, f)} não é importado por ninguém (arquivo morto ou import esquecido)`);

// ---------------------------------------------------------------- configurações repetidas
const keys = new Map();
for (const f of scripts) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/settings\.register\(\s*MODULE_ID\s*,\s*'([^']+)'/g)) keys.set(m[1], [...(keys.get(m[1]) ?? []), relative(ROOT, f)]);
  for (const m of src.matchAll(/^\s*(?:world|client)\('([^']+)'/gm)) keys.set(m[1], [...(keys.get(m[1]) ?? []), relative(ROOT, f)]);
}
for (const [k, where] of keys) if (where.length > 1) fail(`configuração "${k}" registrada ${where.length} vezes (${where.join(', ')})`);

// ---------------------------------------------------------------- README / notas
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const changelog = existsSync(join(ROOT, 'CHANGELOG.md')) ? readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8') : '';
if (!new RegExp(`^- ${mod.version.replace(/\./g, '\\.')}[: ]`, 'm').test(readme + '\n' + changelog)) fail(`sem nota da versão ${mod.version} (linha "- ${mod.version}: ..." no README ou CHANGELOG)`);

// ---------------------------------------------------------------- resultado
if (errors.length) {
  console.error(`✖ ${errors.length} problema(s):\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✔ module.json v${mod.version}, ${scripts.length} scripts, ${keys.size} configurações: tudo certo`);
