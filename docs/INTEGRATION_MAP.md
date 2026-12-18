# Mapa de integração (INTEGRATION_MAP)

Onde o Otherside encosta em código que não é dele. Regra 1 de `docs/ARQUITETURA.md`: só as pontes falam com
código alheio. Toda linha nova aqui ganha conferência em `scripts/core/diagnostics.mjs` quando possível.

| O quê | De quem | Onde usamos | Se mudar |
| --- | --- | --- | --- |
| `#scene-controls`, `#scene-navigation`, `#sidebar`, `#hotbar` (posição) | Foundry v14 | `features/shell/shell.mjs` `measure()` | zonas podem cobrir a UI; a casca cai para borda 0 |
| `ui.sidebar.collapse/expand/expanded` | Foundry v13/v14 | `Shell.syncChat()` | chat não recolhe; nada quebra |
| `renderChatMessageHTML` | Foundry v13+ | `features/shell/results.mjs` | painel APLICAR não aparece |
| `a[data-action][data-id]` nas mensagens (`applyDamage`, `updateResource`, `applyEffect`) | projectfu 5.0 `templates/chat/partials/chat-actions.hbs`, ouvinte em `module/pipelines/damage-pipeline.mjs` | `fu.mjs` `chatTargetActions` / `runChatTargetAction` | painel mostra aviso e manda aplicar pelo chat |
| flags `projectfu.Check`, `projectfu.Item` | projectfu | `results.mjs`, `stage.mjs` | título e resultado do painel ficam genéricos |
