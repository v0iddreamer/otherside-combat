// Lint do Otherside. Roda em todo PR (.github/workflows/check.yml) e antes de cada release.
import globals from 'globals';

// nomes globais que o Foundry v14 e os módulos opcionais deixam na página
const foundry = Object.fromEntries(
  [
    'game', 'canvas', 'ui', 'CONFIG', 'CONST', 'Hooks', 'foundry', 'PIXI',
    'ChatMessage', 'Combat', 'JournalEntry', 'Roll', 'TextEditor', 'FilePicker', 'Dialog',
    'fromUuid', 'fromUuidSync', 'Sequencer', 'Sequence', 'libWrapper',
  ].map((k) => [k, 'readonly']),
);

export default [
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...foundry } },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-dupe-keys': 'error',
      'no-dupe-class-members': 'error',
      'no-unreachable': 'error',
      'no-self-assign': 'error',
      // catch vazio: hoje são ~50; a regra fica como aviso até a fase 2 da reorganização zerar
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['tools/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
  },
];
