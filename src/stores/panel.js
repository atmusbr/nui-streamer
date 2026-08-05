import { computed, reactive } from "vue";

/**
 * Estado reativo do painel de streamers. Singleton simples (mesmo padrão de
 * theme.js/notifications.js) — sem Pinia. App.vue escreve aqui a partir dos
 * eventos NUI; as telas leem e mutam diretamente.
 *
 * Um único painel atende os dois públicos: `isAdmin` (decidido no servidor,
 * nunca no client) escolhe entre a visão do streamer e a administrativa.
 */
export const panel = reactive({
  isOpen: false,
  isAdmin: false,
  screen: "applications", // aba corrente do modo admin
  // Aba do streamer: "channel" | "ranking" | "shop". Separada de `screen` porque a visão do
  // streamer também é embutida numa aba do painel administrativo — uma variável só faria as duas
  // navegações brigarem pelo mesmo estado.
  streamerScreen: "channel",
  platforms: [],

  // Visão do streamer
  application: null, // { Id, Channels, Message, Status, ReviewNote, CreatedAt }
  channels: [],
  sessions: [],
  adjustments: [], // lançamentos manuais de pontos feitos por administradores
  stats: null, // agregados históricos + janela (ver StatsOf no servidor)
  score: 0,
  // Saldo da loja: acumulado menos resgatado. NÃO é `score` — aquele é a pontuação da janela, que
  // define a hierarquia e nunca é gasta. Ver server/shop.lua.
  balance: 0,
  tier: null,
  tierName: null,
  tierWindowDays: 30,
  tierThresholds: {},
  tierNames: {},
  tiers: [], // escada completa { Tier, Score, Name, Salary, Backpack }, do topo para a base
  rules: null, // parâmetros públicos de pontuação, para a tela de candidatura explicar o programa

  // Frescor: `updatedAt` é quando o servidor montou o payload; `polls` é quando cada plataforma
  // foi realmente consultada. A tela recarrega a cada 10s, mas a audiência só muda a cada
  // intervalo de coleta — sem os dois, um número parado parece atual.
  updatedAt: 0,
  polls: [],

  // Visão do admin
  settings: null,

  // Contador (não booleano) pra suportar dialogs aninhados: só permite o
  // Escape do App fechar o painel quando nenhum dialog filho está aberto.
  openDialogs: 0,
});

export function pushDialog() {
  panel.openDialogs++;
}

export function popDialog() {
  panel.openDialogs = Math.max(0, panel.openDialogs - 1);
}

/**
 * Uma tabela Lua vazia serializa como `{}`, não `[]` — o encoder não distingue
 * array vazio de objeto vazio. Sem essa normalização, um streamer sem canais
 * receberia um objeto onde a tela espera lista, e o primeiro `.filter` quebraria.
 */
const asArray = (value) => (Array.isArray(value) ? value : []);

/** Aplica o payload de `streamer:Data` (abertura e recarga). */
export function setData(data) {
  panel.isAdmin = !!data?.IsAdmin;
  panel.platforms = asArray(data?.Platforms);
  panel.application = data?.Application || null;
  panel.channels = asArray(data?.Channels);
  panel.sessions = asArray(data?.Sessions);
  panel.adjustments = asArray(data?.Adjustments);
  panel.stats = data?.Stats || null;
  panel.score = data?.Score || 0;
  panel.balance = data?.Balance || 0;
  panel.tier = data?.Tier ?? null;
  panel.tierName = data?.TierName ?? null;
  panel.tierWindowDays = data?.TierWindowDays || 30;
  panel.updatedAt = data?.UpdatedAt || 0;
  panel.polls = asArray(data?.Polls);
  // Chega como array de { Tier, Score, Name } — convertido aqui para mapas por nível.
  const thresholds = asArray(data?.TierThresholds);
  panel.tierThresholds = Object.fromEntries(
    thresholds.map((entry) => [entry.Tier, Number(entry.Score) || 0]),
  );
  panel.tierNames = Object.fromEntries(thresholds.map((entry) => [entry.Tier, entry.Name]));
  // Índice 1 é o topo; a escada é exibida de baixo para cima, na ordem em que se progride.
  panel.tiers = [...thresholds].sort((a, b) => b.Tier - a.Tier);
  panel.rules = data?.Rules || panel.rules;
  panel.settings = data?.Settings || panel.settings;
}

/** Agregado do que está ao vivo agora, somando os canais do streamer. */
export const liveNow = computed(() => {
  const online = panel.channels.filter((channel) => channel.Online);

  return {
    channels: online.length,
    viewers: online.reduce((sum, channel) => sum + (channel.Viewers || 0), 0),
    peak: online.reduce((max, channel) => Math.max(max, channel.PeakViewers || 0), 0),
    score: online.reduce((sum, channel) => sum + (channel.SessionScore || 0), 0),
    // Transmissão mais antiga em curso: é o "tempo no ar" que faz sentido mostrar.
    startedAt: online.reduce(
      (min, channel) => (channel.StartedAt && (!min || channel.StartedAt < min) ? channel.StartedAt : min),
      0,
    ),
  };
});

/**
 * O jogador é streamer quando tem ao menos um canal aprovado — não pela
 * candidatura, que pode ter sido reprovada depois ou ter os canais removidos.
 */
export const isStreamer = computed(() => panel.channels.length > 0);

/** 0 pendente | 1 aprovada | 2 reprovada */
export const hasPendingApplication = computed(
  () => panel.application?.Status === 0,
);

/**
 * Por que uma transmissão não pontuou.
 *
 * O servidor manda só `Counted`, um booleano — e "não pontuou" sem motivo é a
 * pergunta que vira ticket de suporte, ainda mais desde que o TikTok entrou:
 * live sem título nunca contém a palavra exigida, e o streamer não teria como
 * adivinhar isso olhando a lista.
 *
 * O motivo é calculado aqui e não no servidor porque o painel já recebe `Rules`
 * e a sessão inteira — mandar o texto pronto seria uma string a mais trafegando
 * a cada ciclo de 10s, dizendo o que os dois lados já sabem.
 *
 * A ordem espelha `IsCountable` no servidor: duração, audiência, palavra-chave.
 * Se divergir, o painel passa a culpar o critério errado.
 *
 * @param {object} session
 * @param {number} seconds duração a considerar (a corrente, se estiver ao vivo)
 * @returns {string|null} motivo, ou null quando pontuou
 */
export function scoreBlocker(session, seconds) {
  if (session.Counted) return null;

  const rules = panel.rules || {};
  const minutes = Math.floor((seconds ?? session.DurationSeconds ?? 0) / 60);

  const minDuration = Number(rules.MinDurationMinutes) || 0;
  if (minDuration > 0 && minutes < minDuration) {
    return `Precisa durar ${minDuration} min — tem ${minutes}`;
  }

  const minViewers = Number(rules.MinViewers) || 0;
  if (minViewers > 0 && (session.AvgViewers || 0) < minViewers) {
    return `Precisa de média de ${minViewers} espectadores — teve ${session.AvgViewers || 0}`;
  }

  const keyword = rules.RequiredKeyword;
  if (keyword && !String(session.Title || "").toLowerCase().includes(keyword.toLowerCase())) {
    return session.Title
      ? `O título precisa conter "${keyword}"`
      : `Transmissão sem título — ele precisa conter "${keyword}"`;
  }

  // Espelha o `IsCountable` do servidor: sem `Game` a plataforma não informa categoria (YouTube e
  // TikTok) e o teste é pulado — dizer que "o jogo está errado" ali seria mentira.
  const game = rules.RequiredGame;
  if (game && session.Game && !String(session.Game).toLowerCase().includes(game.toLowerCase())) {
    return `Estava em "${session.Game}" — precisa ser "${game}"`;
  }

  // Nenhum critério conhecido explica: sobra o genérico, para nunca ficar sem tooltip.
  return "Não atingiu os mínimos para pontuar";
}

/** Próximo nível e quanto falta, para a barra de progresso do dashboard. */
export const tierProgress = computed(() => {
  const current = panel.tier ?? 5;
  // Índice 1 é o topo da hierarquia, então "próximo" é o índice imediatamente menor.
  const next = current > 1 ? current - 1 : null;
  if (next === null) return { next: null, name: null, needed: 0, ratio: 1 };

  const target = Number(panel.tierThresholds[next] ?? 0);
  const base = Number(panel.tierThresholds[current] ?? 0);
  const span = Math.max(target - base, 1);

  return {
    next,
    name: panel.tierNames[next] || `nível ${next}`,
    target,
    needed: Math.max(target - panel.score, 0),
    ratio: Math.min(Math.max((panel.score - base) / span, 0), 1),
  };
});
