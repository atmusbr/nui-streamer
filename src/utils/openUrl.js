/**
 * Abre um endereço externo a partir da NUI.
 *
 * `window.open` e `<a target="_blank">` não funcionam aqui: o CEF do FiveM roda
 * a interface num contexto sem navegação externa, e a chamada é simplesmente
 * ignorada. O caminho suportado é a native `openUrl`, que entrega o endereço ao
 * navegador padrão do sistema.
 *
 * Se ela não existir (o painel aberto no navegador durante o dev, por exemplo),
 * cai para copiar o endereço — inútil abrir nada ali, mas ter o link na área de
 * transferência resolve o mesmo problema do usuário.
 *
 * @returns {Promise<"opened"|"copied"|"failed">} o que de fato aconteceu
 */
export default async function openUrl(url) {
  if (!url) return "failed";

  if (typeof window.invokeNative === "function") {
    window.invokeNative("openUrl", url);
    return "opened";
  }

  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
