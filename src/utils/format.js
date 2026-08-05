/** Chave interna do vRP → rótulo legível ("colete_pesado" → "Colete Pesado"). */
export const formatKey = (key) =>
  String(key)
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const numberFormatter = new Intl.NumberFormat("pt-BR");

/** Inteiro no padrão pt-BR (1.234). */
export const formatNumber = (value) => numberFormatter.format(Number(value) || 0);

/** Segundos → "2h 13min" / "45min" / "38s". */
export function formatDuration(seconds) {
  const total = Math.max(Math.floor(Number(seconds) || 0), 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}min`;
  if (minutes > 0) return `${minutes}min`;
  return `${total}s`;
}

/**
 * Unix (segundos) → "05/08 14:03". O servidor manda tudo em unix, então a
 * conversão para o fuso local acontece só aqui, na exibição.
 */
export function formatDateTime(timestamp) {
  const value = Number(timestamp);
  if (!value) return "-";

  const date = new Date(value * 1000);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");

  return `${day}/${month} ${hour}:${minute}`;
}

/** Unix → "14:03". Usado onde a data já está dita por perto (eixo de gráfico, por exemplo). */
export function formatTime(timestamp) {
  const value = Number(timestamp);
  if (!value) return "-";

  const date = new Date(value * 1000);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Unix → "há 3h" / "há 2d", para a fila de candidaturas. */
export function formatRelative(timestamp) {
  const value = Number(timestamp);
  if (!value) return "-";

  const elapsed = Math.max(Math.floor(Date.now() / 1000) - value, 0);
  if (elapsed < 60) return "agora";
  if (elapsed < 3600) return `há ${Math.floor(elapsed / 60)}min`;
  if (elapsed < 86400) return `há ${Math.floor(elapsed / 3600)}h`;
  return `há ${Math.floor(elapsed / 86400)}d`;
}

/**
 * Unix → "agora" / "há 12s" / "há 3min", com granularidade de segundo.
 *
 * Diferente de `formatRelative`, recebe o instante atual em vez de ler o relógio
 * por conta própria: quem exibe frescor mantém um `now` reativo que avança a cada
 * segundo, e passar esse valor é o que faz o texto contar sozinho na tela.
 */
export function formatAgo(timestamp, now) {
  const value = Number(timestamp);
  if (!value) return "nunca";

  const elapsed = Math.max((Number(now) || Math.floor(Date.now() / 1000)) - value, 0);
  if (elapsed < 5) return "agora";
  if (elapsed < 60) return `há ${elapsed}s`;
  if (elapsed < 3600) return `há ${Math.floor(elapsed / 60)}min`;
  if (elapsed < 86400) return `há ${Math.floor(elapsed / 3600)}h`;
  return `há ${Math.floor(elapsed / 86400)}d`;
}

/** Cor de marca por plataforma, usada nos selos. */
export const platformColor = (platform) =>
  ({
    Twitch: "text-purple-400 bg-purple-400/10 ring-purple-400/20",
    Kick: "text-emerald-400 bg-emerald-400/10 ring-emerald-400/20",
    Youtube: "text-red-500 bg-red-500/10 ring-red-500/20",
    // A marca do TikTok é preta com ciano e rosa; num painel escuro o preto some, então fica o
    // ciano, que é a cor da marca que sobrevive ao fundo.
    Tiktok: "text-cyan-400 bg-cyan-400/10 ring-cyan-400/20",
  })[platform] || "text-white/60 bg-white/5 ring-white/10";
