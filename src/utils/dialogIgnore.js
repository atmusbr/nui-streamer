/**
 * Registro global dos elementos que o onClickOutside dos Dialog.vue deve
 * ignorar. Dropdown.vue é Teleportado pro <body> (fora da árvore DOM do
 * Dialog) — singleton de módulo (mesmo espírito de stores/theme.js e
 * stores/notifications.js) em vez de provide/inject.
 */
export const dialogIgnore = [];
