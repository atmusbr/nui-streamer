/**
 * Mock do ambiente NUI/FiveM usado exclusivamente no navegador durante o dev.
 * Simula os callbacks do servidor e o estado do programa de streamers.
 *
 * Como o painel serve dois públicos (streamer e admin) e o modo é decidido no
 * servidor, `window.nui` expõe uma persona por estado da interface — é o
 * principal recurso de teste aqui. Junto vão interruptores de falha
 * (`breakPoll`, `breakDelivery`, `setBalance`), porque vários estados da tela só
 * existem quando algo dá errado e sem eles nunca seriam vistos no navegador.
 *
 * O catálogo de itens NÃO é simulado: vem do mesmo `Theme` que o painel busca no
 * CDN, então as chaves usadas na loja abaixo são as reais do vRP.
 */
import isBrowser from "@utils/isBrowser";
import { theme } from "@stores/theme";
import { panel } from "@stores/panel";

if (import.meta.env.DEV && isBrowser()) {
  const RESOURCE = "streamer";
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const send = (Action, Payload) => window.postMessage({ Action, Payload }, "*");
  const now = () => Math.floor(Date.now() / 1000);

  const PLATFORMS = ["Twitch", "Kick", "Youtube", "Tiktok"];
  // Espelha a Hierarchy do grupo Streamer no vRP (índice 1 = topo).
  const TIER_NAMES = { 1: "Lenda", 2: "Elite", 3: "Destaque", 4: "Parceiro", 5: "Iniciante" };
  const URL_OF = {
    Twitch: (identifier) => `https://twitch.tv/${identifier}`,
    Kick: (identifier) => `https://kick.com/${identifier}`,
    Youtube: (identifier) =>
      identifier.startsWith("UC")
        ? `https://youtube.com/channel/${identifier}`
        : `https://youtube.com/${identifier}`,
    Tiktok: (identifier) => `https://www.tiktok.com/@${identifier}/live`,
  };

  let isAdmin = false;
  // false = ainda não é streamer (mostra o formulário); troque com nui.asStreamer()
  let hasChannels = true;
  // Interruptores de falha. Alguns estados da interface só aparecem quando algo dá errado, e sem
  // um jeito de provocar isso eles nunca seriam vistos no navegador.
  let breakPoll = false;
  let breakDelivery = false;

  let applications = [
    {
      Id: 1,
      Passport: 42,
      Name: "Camila Santos",
      Channels: [
        { Platform: "Twitch", Identifier: "camilasantos" },
        { Platform: "Kick", Identifier: "camila" },
      ],
      Message: "Transmito todo dia às 20h, foco em roleplay policial.",
      Kind: 0,
      Status: 0,
      CreatedAt: now() - 5400,
    },
    {
      Id: 2,
      Passport: 77,
      Name: "Pedro Oliveira",
      Channels: [{ Platform: "Kick", Identifier: "pedrooliveira" }],
      Message: null,
      Kind: 0,
      Status: 0,
      CreatedAt: now() - 172800,
    },
    {
      Id: 3,
      Passport: 12,
      Name: "Marina Costa",
      Channels: [{ Platform: "Twitch", Identifier: "marinacostaoficial" }],
      Current: [{ Id: 3, Platform: "Twitch", Identifier: "marinacosta" }],
      Message: "Renomeei o canal.",
      Kind: 1,
      Status: 0,
      CreatedAt: now() - 900,
    },
  ];

  const channels = [
    { Id: 1, Passport: 1, Name: "Felipe Medeiros", Platform: "Twitch", Identifier: "felipemedeiros", Enabled: true, Connected: true, Online: true, Viewers: 184, PeakViewers: 210, AvgViewers: 168, SampleCount: 62, SessionId: 101, SessionScore: 743, Title: "GTA RP — chegando na cidade!", Game: "Grand Theft Auto V", StartedAt: now() - 7400, LastSeenAt: now() - 20, Simulated: false },
    { Id: 2, Passport: 1, Name: "Felipe Medeiros", Platform: "Kick", Identifier: "felipe", Enabled: true, Connected: true, Online: false, Viewers: 0, PeakViewers: 0, AvgViewers: 0, SampleCount: 0, SessionScore: 0, Simulated: false },
    { Id: 3, Passport: 12, Name: "Marina Costa", Platform: "Twitch", Identifier: "marinacosta", Enabled: true, Connected: true, Online: true, Viewers: 42, PeakViewers: 58, AvgViewers: 39, SampleCount: 15, SessionId: 104, SessionScore: 88, Title: "Plantão médico", Game: "Grand Theft Auto V", StartedAt: now() - 1800, LastSeenAt: now() - 35, Simulated: true },
    // Fora da cidade: canal ativo, mas o poll nem chega a consultá-lo.
    { Id: 4, Passport: 24, Name: "Arthur Ribeiro", Platform: "Kick", Identifier: "arthur", Enabled: true, Connected: false, Online: false, Viewers: 0, PeakViewers: 0, AvgViewers: 0, SampleCount: 0, SessionScore: 0, Simulated: false },
    { Id: 5, Passport: 1, Name: "Felipe Medeiros", Platform: "Youtube", Identifier: "@felipemedeiros", Enabled: true, Connected: true, Online: true, Viewers: 96, PeakViewers: 128, AvgViewers: 88, SampleCount: 41, SessionId: 105, SessionScore: 312, Title: "GTA RP ao vivo — plantão da madrugada", StartedAt: now() - 5200, LastSeenAt: now() - 45, Simulated: false },
    { Id: 6, Passport: 12, Name: "Marina Costa", Platform: "Tiktok", Identifier: "marinacosta", Enabled: true, Connected: true, Online: false, Viewers: 0, PeakViewers: 0, AvgViewers: 0, SampleCount: 0, SessionScore: 0, Simulated: false },
  ];

  for (const channel of channels) {
    channel.Url = URL_OF[channel.Platform](channel.Identifier);
  }

  /**
   * Faz a audiência e a pontuação andarem sozinhas a cada consulta. Sem isso não
   * dá para ver no navegador se o painel realmente se atualiza — a tela ficaria
   * idêntica ciclo após ciclo, e um bug de reatividade passaria despercebido.
   */
  const drift = () => {
    for (const channel of channels) {
      if (!channel.Online) continue;

      const delta = Math.round((Math.random() - 0.45) * Math.max(channel.Viewers * 0.08, 3));
      channel.Viewers = Math.max(channel.Viewers + delta, 1);
      channel.PeakViewers = Math.max(channel.PeakViewers, channel.Viewers);
      channel.SampleCount += 1;
      channel.AvgViewers = Math.round(
        (channel.AvgViewers * (channel.SampleCount - 1) + channel.Viewers) / channel.SampleCount,
      );
      channel.SessionScore += Math.round(1 + channel.Viewers * 0.05);
      channel.LastSeenAt = now();

      const session = sessions.find((item) => item.ChannelId === channel.Id && !item.EndedAt);
      if (session) {
        session.Viewers = channel.Viewers;
        session.PeakViewers = channel.PeakViewers;
        session.AvgViewers = channel.AvgViewers;
        session.SampleCount = channel.SampleCount;
        session.Score = channel.SessionScore;
        session.LastSeenAt = channel.LastSeenAt;
        session.DurationSeconds = now() - session.StartedAt;
      }
    }
  };

  // Gera amostras com uma curva plausível (sobe, platô, cai) para o gráfico ter forma.
  const buildSamples = (startedAt, duration, peak) => {
    const result = [];
    const step = 120;
    for (let elapsed = 0; elapsed <= duration; elapsed += step) {
      const ratio = elapsed / duration;
      const shape = Math.sin(Math.PI * Math.min(ratio * 1.15, 1));
      result.push({
        Viewers: Math.max(Math.round(peak * shape * (0.85 + Math.random() * 0.3)), 1),
        Timestamp: startedAt + elapsed,
      });
    }
    return result;
  };

  const sessions = [
    { Id: 101, ChannelId: 1, Platform: "Twitch", Title: "GTA RP — chegando na cidade!", Game: "Grand Theft Auto V", StartedAt: now() - 7400, EndedAt: null, DurationSeconds: 7400, PeakViewers: 210, AvgViewers: 168, SampleCount: 62, Viewers: 184, LastSeenAt: now() - 20, Score: 743, Counted: true },
    { Id: 102, ChannelId: 1, Platform: "Twitch", Title: "Assalto ao banco central", StartedAt: now() - 96000, EndedAt: now() - 82000, DurationSeconds: 14000, PeakViewers: 320, AvgViewers: 245, SampleCount: 117, Score: 1200, Counted: true },
    { Id: 103, ChannelId: 2, Platform: "Kick", Title: "Só passando pra testar", Game: "Just Chatting", StartedAt: now() - 180000, EndedAt: now() - 179700, DurationSeconds: 300, PeakViewers: 4, AvgViewers: 3, SampleCount: 5, Score: 0, Counted: false },
    // Duração e audiência em ordem, mas jogo errado: é o único caminho que exercita o motivo
    // "estava em X — precisa ser Y" no tooltip da pontuação.
    { Id: 106, ChannelId: 1, Platform: "Twitch", Title: "Maratona de outro jogo", Game: "Counter-Strike 2", StartedAt: now() - 300000, EndedAt: now() - 288000, DurationSeconds: 12000, PeakViewers: 190, AvgViewers: 150, SampleCount: 100, Score: 0, Counted: false },
    { Id: 105, ChannelId: 5, Platform: "Youtube", Title: "GTA RP ao vivo — plantão da madrugada", StartedAt: now() - 5200, EndedAt: null, DurationSeconds: 5200, PeakViewers: 128, AvgViewers: 88, SampleCount: 41, Viewers: 96, LastSeenAt: now() - 45, Score: 312, Counted: true },
  ];

  const settings = {
    // YouTube e TikTok consultam um canal por requisição, então o intervalo é maior.
    PollSeconds: { Twitch: 60, Kick: 60, Youtube: 300, Tiktok: 180 },
    RequiredGame: "Grand Theft Auto V",
    AnnounceLive: true,
    AnnounceCooldownMinutes: 60,
    AnnounceMinViewers: 0,
    // Uma faixa normal e uma que atravessa a meia-noite, para as duas serem vistas na tela.
    HourMultipliers: [
      { Name: "Madrugada", From: 0, To: 6, Multiplier: 2 },
      { Name: "Fim de noite", From: 22, To: 2, Multiplier: 1.5 },
    ],
    PointsPerMinute: 1,
    ViewerWeight: 0.05,
    MaxScorePerSession: 2000,
    MinViewers: 0,
    MinDurationMinutes: 10,
    RequiredKeyword: "",
    SampleRetentionDays: 30,
    TierWindowDays: 30,
    AutoPromote: true,
    // Salário e mochila espelham o grupo Streamer em vrp/config/Global.lua.
    TierThresholds: [
      { Tier: 1, Score: 12000, Name: TIER_NAMES[1], Salary: 15000, Backpack: 75 },
      { Tier: 2, Score: 6000, Name: TIER_NAMES[2], Salary: 12500, Backpack: 60 },
      { Tier: 3, Score: 3000, Name: TIER_NAMES[3], Salary: 10000, Backpack: 45 },
      { Tier: 4, Score: 1000, Name: TIER_NAMES[4], Salary: 7500, Backpack: 30 },
      { Tier: 5, Score: 0, Name: TIER_NAMES[5], Salary: 5000, Backpack: 15 },
    ],
  };

  // Loja. O saldo é derivado (ganho - resgatado), igual ao servidor: aqui `earned` faz as vezes da
  // soma das sessões pontuadas, e cada resgate desconta.
  let earned = 9840;

  // A recompensa É o item do vRP: nome, descrição e imagem saem do catálogo (Theme.items). As
  // chaves abaixo são as reais do vRP — com chave inventada o ItemSelect e a vitrine ficariam
  // vazios, e o mock não serviria para conferir a tela.
  //
  // O seed cobre de propósito todos os estados que a loja precisa saber desenhar: ilimitado,
  // estoque baixo, limite por jogador já parcialmente usado, esgotado e desativado.
  let shopItems = [
    { Id: 1, Item: "vest", Category: "Equipamento", Cost: 800, Amount: 1, Stock: -1, PerPlayer: 0, Enabled: true, Taken: 0 },
    { Id: 2, Item: "bandage", Category: "Equipamento", Cost: 400, Amount: 5, Stock: 12, PerPlayer: 0, Enabled: true, Taken: 0 },
    { Id: 3, Item: "handcuff", Category: "Equipamento", Cost: 1200, Amount: 1, Stock: 3, PerPlayer: 1, Enabled: true, Taken: 0 },
    { Id: 4, Item: "radio", Category: "Equipamento", Cost: 2600, Amount: 1, Stock: -1, PerPlayer: 1, Enabled: true, Taken: 0 },
    { Id: 5, Item: "water", Category: "Consumível", Cost: 100, Amount: 10, Stock: -1, PerPlayer: 4, Enabled: true, Taken: 1 },
    { Id: 6, Item: "hamburger", Category: "Consumível", Cost: 250, Amount: 3, Stock: -1, PerPlayer: 0, Enabled: true, Taken: 0 },
    { Id: 7, Item: "purifiedwater", Category: "Consumível", Cost: 900, Amount: 1, Stock: 0, PerPlayer: 0, Enabled: true, Taken: 0 },
    { Id: 8, Item: "medkit", Category: "Exclusivo", Cost: 12000, Amount: 1, Stock: 5, PerPlayer: 1, Enabled: false, Taken: 0 },
  ];

  // O servidor grava o NOME resolvido no pedido, não a chave: o registro precisa se explicar
  // sozinho numa consulta SQL. O mock faz igual, via `label()`.
  let shopOrders = [
    { Id: 1, Passport: 1, Name: "Felipe Medeiros", Item: "Garrafa de Água", Cost: 100, Quantity: 1, Type: "item", Delivered: true, CreatedAt: now() - 260000 },
    { Id: 2, Passport: 12, Name: "Marina Costa", Item: "Colete Balístico", Cost: 800, Quantity: 1, Type: "item", Delivered: false, CreatedAt: now() - 4000 },
  ];

  /** Nome do item pelo catálogo já carregado pelo tema; cai para a chave se ainda não veio. */
  const label = (key) => theme.value.items?.[key]?.Name || key;

  // Ganho + ajustes − resgatado, igual ao ShopBalance do servidor.
  const balance = () =>
    Math.max(
      earned + adjustedOf(1) - shopOrders.filter((o) => o.Passport === 1).reduce((sum, o) => sum + o.Cost, 0),
      0,
    );

  // Um crédito e um débito: os dois lados aparecem no painel do streamer e no detalhe do admin.
  let adjustments = [
    { Id: 1, Passport: 1, Score: 500, Reason: "Transmissão de 3h não detectada pela API da Kick.", CreatedBy: 9, CreatedByName: "Administração", CreatedAt: now() - 90000 },
    { Id: 2, Passport: 1, Score: -200, Reason: "Pontuação duplicada por falha na retomada.", CreatedBy: 9, CreatedByName: "Administração", CreatedAt: now() - 40000 },
  ];

  const adjustedOf = (passport) =>
    adjustments.filter((a) => a.Passport === passport).reduce((sum, a) => sum + a.Score, 0);

  let application = null;

  /** Espelha HourMultiplier() do servidor, inclusive a faixa que atravessa a meia-noite. */
  const hourMultiplier = () => {
    const hour = new Date().getHours();
    let value = 1;
    let name = "";

    for (const range of settings.HourMultipliers || []) {
      const inside =
        range.From <= range.To
          ? hour >= range.From && hour < range.To
          : hour >= range.From || hour < range.To;

      if (inside && range.Multiplier > value) {
        value = range.Multiplier;
        name = range.Name;
      }
    }

    return { value, name };
  };

  const pollList = () =>
    PLATFORMS.map((platform, index) => ({
      Platform: platform,
      At: now() - Math.floor(Math.random() * settings.PollSeconds[platform]),
      // Com breakPoll só a Kick falha: uma plataforma no ar e outra fora é o caso que interessa
      // ver — a barra precisa apontar a que quebrou, não virar um alarme genérico.
      Ok: !(breakPoll && index === 1),
      Idle: false,
      Error: breakPoll && index === 1 ? "convars streamer_kick_client_id/secret não configuradas" : undefined,
      Interval: settings.PollSeconds[platform],
    }));

  const payload = () => {
    drift();

    return {
      IsAdmin: isAdmin,
      Platforms: PLATFORMS,
      Application: application ? clone(application) : null,
      Channels: hasChannels ? channels.filter((c) => c.Passport === 1).map(clone) : [],
      Sessions: hasChannels ? sessions.map(clone) : [],
      Adjustments: hasChannels ? adjustments.filter((a) => a.Passport === 1).map(clone) : [],
      Stats: hasChannels
        ? {
            Sessions: 34,
            Seconds: 486000,
            Peak: 320,
            Score: 9840,
            Days: 21,
            LastAt: now() - 7400,
            WindowSessions: 12,
            WindowSeconds: 158000,
            AvgViewers: 152,
            AvgDuration: 14294,
            ScorePerHour: 72.9,
          }
        : null,
      Score: hasChannels ? Math.max(1943 + adjustedOf(1), 0) : 0,
      Balance: hasChannels ? balance() : 0,
      Tier: hasChannels ? 4 : null,
      TierName: hasChannels ? TIER_NAMES[4] : null,
      TierWindowDays: settings.TierWindowDays,
      TierThresholds: clone(settings.TierThresholds),
      // Regras vão para todo mundo; `Settings` (editável) continua só para admin.
      Rules: {
        PointsPerMinute: settings.PointsPerMinute,
        ViewerWeight: settings.ViewerWeight,
        MaxScorePerSession: settings.MaxScorePerSession,
        MinViewers: settings.MinViewers,
        MinDurationMinutes: settings.MinDurationMinutes,
        RequiredKeyword: settings.RequiredKeyword,
        RequiredGame: settings.RequiredGame,
        TierWindowDays: settings.TierWindowDays,
        HourMultipliers: clone(settings.HourMultipliers),
        // No servidor quem resolve é a hora DELE; aqui a do navegador serve para ver a tela.
        HourMultiplier: hourMultiplier().value,
        HourMultiplierName: hourMultiplier().name,
      },
      UpdatedAt: now(),
      Polls: pollList(),
      ...(isAdmin ? { Settings: clone(settings) } : {}),
    };
  };

  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => RESOURCE;
  }

  const realFetch = window.fetch.bind(window);
  let themeCache = null;

  const getTheme = async () => {
    if (!themeCache) {
      try {
        themeCache = await (await realFetch(THEME_URL)).json();
      } catch (error) {
        console.warn("[mock] Falha ao buscar o tema; usando defaults.", error);
        themeCache = { main: "#5865f2", mainText: "#ffffff" };
      }
    }
    return { ...themeCache };
  };

  const callbacks = {
    Theme: getTheme,
    Close: () => true,
    Refresh: () => payload(),

    Apply: (body) => {
      if (!body.Channels || body.Channels.length === 0) {
        return { Success: false, Message: "Informe pelo menos um canal." };
      }

      const kind = Number(body.Kind) === 1 ? 1 : 0;
      application = {
        Id: 99,
        Channels: body.Channels,
        Message: body.Message,
        Kind: kind,
        Status: 0,
        CreatedAt: now(),
      };

      return {
        Success: true,
        Message: kind === 1 ? "Pedido de troca enviado! Aguarde a análise." : "Candidatura enviada! Aguarde a análise.",
      };
    },

    Applications: () => applications.filter((a) => a.Status === 0).map(clone),

    Review: (body) => {
      const target = applications.find((a) => a.Id === body.Id);
      if (!target) return { Success: false, Message: "Candidatura não encontrada." };
      if (!body.Approved && !(body.Note || "").trim()) {
        return { Success: false, Message: "Informe o motivo da reprovação." };
      }

      // Aprovar uma troca aplica o identificador no lugar, mantendo o mesmo Id do canal — é o que o
      // servidor faz, e é o que preserva a ligação com o histórico de transmissões.
      if (body.Approved && target.Kind === 1) {
        for (const entry of target.Channels) {
          const channel = channels.find(
            (item) => item.Passport === target.Passport && item.Platform === entry.Platform,
          );
          if (channel) {
            channel.Identifier = entry.Identifier;
            channel.Url = URL_OF[channel.Platform](entry.Identifier);
          }
        }
      }

      applications = applications.filter((a) => a.Id !== body.Id);
      return { Success: true, Message: body.Approved ? "Pedido aprovado." : "Pedido reprovado." };
    },

    Adjust: (body) => {
      const score = Math.floor(Number(body.Score) || 0);
      if (score === 0) return { Success: false, Message: "Informe um valor diferente de zero." };
      if (!String(body.Reason || "").trim()) {
        return { Success: false, Message: "Informe o motivo do ajuste." };
      }

      adjustments.unshift({
        Id: Math.max(0, ...adjustments.map((a) => a.Id)) + 1,
        Passport: Number(body.Passport),
        Score: score,
        Reason: body.Reason,
        CreatedBy: 9,
        CreatedByName: "Administração",
        CreatedAt: now(),
      });

      return { Success: true, Message: `Pontuação ajustada em ${score > 0 ? "+" : ""}${score}.` };
    },

    Adjustments: (body) => {
      const passport = typeof body === "object" ? body?.Passport : body;
      return adjustments.filter((a) => a.Passport === Number(passport ?? 1)).map(clone);
    },

    AddStreamer: (body) => {
      const passport = Number(body.Passport);
      if (!passport) return { Success: false, Message: "Informe um passaporte válido." };

      // No servidor quem valida é vRP.Identity; aqui basta um passaporte "conhecido".
      if (passport > 999) {
        return { Success: false, Message: `Não existe personagem com o passaporte ${passport}.` };
      }

      if (channels.some((c) => c.Passport === passport)) {
        return { Success: false, Message: "Esse passaporte já é streamer. Edite os canais dele na lista." };
      }

      for (const entry of body.Channels) {
        if (channels.some((c) => c.Platform === entry.Platform && c.Identifier === entry.Identifier)) {
          return {
            Success: false,
            Message: `O canal ${entry.Identifier} da ${entry.Platform} já está vinculado a outro streamer.`,
          };
        }
      }

      for (const entry of body.Channels) {
        channels.push({
          Id: Math.max(0, ...channels.map((c) => c.Id)) + 1,
          Passport: passport,
          Name: `Personagem #${passport}`,
          Platform: entry.Platform,
          Identifier: entry.Identifier,
          Url: URL_OF[entry.Platform](entry.Identifier),
          Enabled: true,
          Connected: false,
          Online: false,
          Viewers: 0,
          PeakViewers: 0,
          AvgViewers: 0,
          SampleCount: 0,
          SessionScore: 0,
          Simulated: false,
        });
      }

      applications = applications.filter((a) => a.Passport !== passport);

      return { Success: true, Message: `Personagem #${passport} cadastrado como streamer.` };
    },

    EditChannel: (body) => {
      const channel = channels.find((c) => c.Id === body.Id);
      if (!channel) return { Success: false, Message: "Canal não encontrado." };

      const identifier = String(body.Identifier || "").trim().toLowerCase();
      if (!identifier) return { Success: false, Message: "Informe o canal." };
      if (identifier === channel.Identifier) {
        return { Success: false, Message: "O canal informado é o mesmo já cadastrado." };
      }

      channel.Identifier = identifier;
      channel.Url = URL_OF[channel.Platform](identifier);
      channel.Online = false;
      channel.Viewers = 0;

      return { Success: true, Message: "Canal alterado." };
    },

    Streamers: () => {
      drift();

      const seen = new Map();
      for (const channel of channels) {
        if (seen.has(channel.Passport)) continue;

        const own = channels.filter((c) => c.Passport === channel.Passport);
        const online = own.filter((c) => c.Online);
        const tier = channel.Passport === 1 ? 4 : 5;

        seen.set(channel.Passport, {
          Passport: channel.Passport,
          Name: channel.Name,
          Channels: own.map(clone),
          Score: channel.Passport === 1 ? 1943 : channel.Passport === 12 ? 820 : 0,
          Sessions: channel.Passport === 1 ? 12 : channel.Passport === 12 ? 4 : 0,
          Seconds: channel.Passport === 1 ? 158000 : channel.Passport === 12 ? 41000 : 0,
          Peak: own.reduce((max, c) => Math.max(max, c.PeakViewers || 0), 0),
          LastAt: online.length > 0 ? now() : now() - 260000,
          Online: online.length,
          Viewers: online.reduce((sum, c) => sum + c.Viewers, 0),
          Tier: tier,
          TierName: TIER_NAMES[tier],
        });
      }

      return [...seen.values()].sort((a, b) =>
        (a.Online > 0) !== (b.Online > 0) ? (a.Online > 0 ? -1 : 1) : b.Score - a.Score,
      );
    },

    Sessions: () => sessions.map(clone),

    Ranking: () => {
      drift();

      const seed = [
        { Passport: 1, Name: "Felipe Medeiros", Score: 1943, Sessions: 12, Seconds: 158000, Peak: 320, Tier: 4 },
        { Passport: 12, Name: "Marina Costa", Score: 820, Sessions: 4, Seconds: 41000, Peak: 58, Tier: 5 },
        { Passport: 24, Name: "Arthur Ribeiro", Score: 310, Sessions: 2, Seconds: 12000, Peak: 19, Tier: 5 },
      ];

      return {
        Entries: seed
          .sort((a, b) => b.Score - a.Score)
          .map((entry, index) => {
            const own = channels.filter((c) => c.Passport === entry.Passport);
            const online = own.filter((c) => c.Online);

            return {
              ...entry,
              Position: index + 1,
              Self: entry.Passport === 1,
              // Com endereço: os selos do ranking levam para a transmissão.
              Channels: own.map((c) => ({
                Platform: c.Platform,
                Identifier: c.Identifier,
                Url: c.Url,
                Online: c.Online,
                Viewers: c.Viewers,
              })),
              Online: online.length,
              Viewers: online.reduce((sum, c) => sum + c.Viewers, 0),
              TierName: TIER_NAMES[entry.Tier],
            };
          }),
        TierWindowDays: settings.TierWindowDays,
        UpdatedAt: now(),
      };
    },

    Shop: () => ({
      Items: shopItems.filter((item) => isAdmin || item.Enabled).map(clone),
      Orders: shopOrders
        .filter((order) => order.Passport === 1)
        .map((order) => ({ ...order, Name: order.Item })),
      Balance: balance(),
      IsAdmin: isAdmin,
    }),

    Buy: (body) => {
      const item = shopItems.find((i) => i.Id === body.Id);
      if (!item) return { Success: false, Message: "Item não encontrado." };

      const quantity = Math.max(Number(body.Amount) || 1, 1);
      if (item.Stock >= 0 && item.Stock < quantity) {
        return {
          Success: false,
          Message: item.Stock === 0 ? "Este item está esgotado." : `Restam apenas ${item.Stock} unidade(s).`,
        };
      }

      if (item.PerPlayer > 0 && item.Taken + quantity > item.PerPlayer) {
        return {
          Success: false,
          Message: `Seu limite é de ${item.PerPlayer} unidade(s); você já resgatou ${item.Taken}.`,
        };
      }

      const cost = item.Cost * quantity;
      if (balance() < cost) {
        return { Success: false, Message: `Saldo insuficiente. Faltam ${cost - balance()} pontos.` };
      }

      const units = item.Amount * quantity;
      const name = label(item.Item);

      // No servidor a entrega falha quando a mochila está cheia, e o pedido fica pendente para o
      // admin resolver. `nui.breakDelivery()` reproduz esse caminho, que é o único jeito de ver a
      // fila de entregas com algo dentro.
      const delivered = !breakDelivery;

      shopOrders.unshift({
        Id: Math.max(0, ...shopOrders.map((o) => o.Id)) + 1,
        Passport: 1,
        Name: "Felipe Medeiros",
        Item: name,
        Cost: cost,
        Quantity: quantity,
        Type: "item",
        Delivered: delivered,
        CreatedAt: now(),
      });

      item.Taken += quantity;
      if (item.Stock > 0) item.Stock = Math.max(item.Stock - quantity, 0);

      return {
        Success: true,
        Message: delivered
          ? `${units}x ${name} resgatado!`
          : `${units}x ${name} resgatado. A entrega ficou pendente — procure um administrador.`,
        Balance: balance(),
      };
    },

    SaveShopItem: (body) => {
      if (!body.Item) return { Success: false, Message: "Escolha um item válido do inventário." };

      const next = {
        Item: body.Item,
        Category: body.Category || "Geral",
        Cost: Number(body.Cost) || 0,
        Amount: Number(body.Amount) || 1,
        Stock: body.Stock == null ? -1 : Number(body.Stock),
        PerPlayer: Number(body.PerPlayer) || 0,
        Enabled: !!body.Enabled,
      };

      const existing = shopItems.find((i) => i.Id === body.Id);
      if (existing) Object.assign(existing, next);
      else shopItems.push({ ...next, Id: Math.max(0, ...shopItems.map((i) => i.Id)) + 1, Taken: 0 });

      return { Success: true, Message: "Item salvo." };
    },

    RemoveShopItem: (body) => {
      shopItems = shopItems.filter((i) => i.Id !== body.Id);
      return { Success: true, Message: "Item removido." };
    },

    ShopOrders: () => shopOrders.map(clone),

    MarkDelivered: (body) => {
      const order = shopOrders.find((o) => o.Id === body.Id);
      if (!order || order.Delivered) {
        return { Success: false, Message: "Pedido não encontrado ou já entregue." };
      }
      order.Delivered = true;
      return { Success: true, Message: "Entrega marcada como concluída." };
    },

    Samples: (body) => {
      const id = typeof body === "object" ? body?.Id : body;
      const session = sessions.find((s) => s.Id === Number(id)) || sessions[0];
      return buildSamples(session.StartedAt, session.DurationSeconds, session.PeakViewers);
    },

    Live: () => {
      drift();

      return {
        Channels: channels
          .map(clone)
          .sort((a, b) => (a.Online === b.Online ? b.Viewers - a.Viewers : a.Online ? -1 : 1)),
        Polls: pollList(),
        UpdatedAt: now(),
      };
    },

    ToggleChannel: (body) => {
      const channel = channels.find((c) => c.Id === body.Id);
      if (!channel) return { Success: false, Message: "Canal não encontrado." };
      channel.Enabled = body.Enabled;
      if (!channel.Enabled) channel.Online = false;
      return { Success: true };
    },

    RemoveChannel: (body) => {
      const index = channels.findIndex((c) => c.Id === body.Id);
      if (index < 0) return { Success: false, Message: "Canal não encontrado." };
      channels.splice(index, 1);
      return { Success: true };
    },

    Simulate: (body) => {
      const channel = channels.find((c) => c.Id === body.Id);
      if (!channel) return { Success: false, Message: "Canal não encontrado." };
      channel.Simulated = !!body.Online;
      channel.Online = !!body.Online;
      channel.Viewers = body.Online ? Number(body.Viewers) || 0 : 0;
      channel.PeakViewers = body.Online ? channel.Viewers : 0;
      channel.AvgViewers = channel.Viewers;
      channel.SampleCount = body.Online ? 1 : 0;
      channel.SessionScore = 0;
      channel.StartedAt = body.Online ? now() : undefined;
      channel.LastSeenAt = body.Online ? now() : undefined;
      channel.Title = body.Online ? "[Simulação] Transmissão de teste" : undefined;
      return { Success: true };
    },

    SaveSettings: (body) => {
      for (const platform of PLATFORMS) {
        if (Number(body.PollSeconds?.[platform]) < 30) {
          return { Success: false, Message: `O intervalo da ${platform} precisa ser de pelo menos 30 segundos.` };
        }
      }
      Object.assign(settings, clone(body));
      return { Success: true, Message: "Configurações salvas.", Settings: clone(settings) };
    },
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:streamer|vrp|nui-fallback)\/(.+)$/.exec(url);
    if (!match) return realFetch(input, init);

    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      // Corpo não-JSON: mantém objeto vazio.
    }

    const handler = callbacks[match[1]];
    const data = handler ? await handler(body) : {};
    console.log(`[mock] ${match[1]}`, body, data);
    return new Response(JSON.stringify(data ?? {}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;

    const style = document.body.style;
    style.backgroundImage = `url("${BACKGROUND_URL}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
    style.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  const open = () => send("Open", payload());

  /** Volta para a primeira aba: trocar de persona sem isso deixaria a tela na aba anterior. */
  const openAs = (mutate) => {
    mutate();
    panel.streamerScreen = "channel";
    panel.screen = "applications";
    open();
  };

  window.nui = {
    send,
    open,
    close: () => send("Close"),
    /** Modo administrativo (candidaturas, ao vivo, streamers, loja, meu canal) */
    asAdmin: () =>
      openAs(() => {
        isAdmin = true;
      }),
    /** Modo streamer já aprovado (dashboard + histórico + ranking + loja) */
    asStreamer: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = true;
        application = null;
      }),
    /** Jogador comum sem candidatura (formulário + guia do programa) */
    asCandidate: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = false;
        application = null;
      }),
    /** Jogador com candidatura em análise */
    asPending: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = false;
        application = {
          Id: 99,
          Channels: [
            { Platform: "Twitch", Identifier: "meucanal" },
            { Platform: "Kick", Identifier: "meucanal" },
          ],
          Message: "Transmito de segunda a sexta, das 19h às 23h.",
          Kind: 0,
          Status: 0,
          CreatedAt: now() - 3600,
        };
      }),
    /** Jogador com candidatura reprovada (mostra o motivo e reabre o formulário preenchido) */
    asRejected: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = false;
        application = {
          Id: 99,
          Channels: [{ Platform: "Twitch", Identifier: "meucanal" }],
          Kind: 0,
          Status: 2,
          ReviewNote: "O canal informado não tem transmissões recentes de GTA RP.",
          CreatedAt: now() - 86400,
          ReviewedAt: now() - 3600,
        };
      }),
    /** Streamer com pedido de troca de canal em análise (trava o botão "Trocar canal") */
    asChangePending: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = true;
        application = {
          Id: 98,
          Channels: [{ Platform: "Twitch", Identifier: "felipemedeiros2" }],
          Kind: 1,
          Status: 0,
          CreatedAt: now() - 1200,
        };
      }),
    /** Streamer com troca reprovada (mostra o aviso vermelho acima da lista) */
    asChangeRejected: () =>
      openAs(() => {
        isAdmin = false;
        hasChannels = true;
        application = {
          Id: 98,
          Channels: [{ Platform: "Twitch", Identifier: "felipemedeiros2" }],
          Kind: 1,
          Status: 2,
          ReviewNote: "O canal novo ainda não tem histórico de transmissões.",
          CreatedAt: now() - 90000,
          ReviewedAt: now() - 3600,
        };
      }),
    /** Ajusta o saldo da loja — use 0 para ver os botões bloqueados por saldo insuficiente. */
    setBalance: (value) => {
      earned = Math.max(Number(value) || 0, 0) + shopOrders
        .filter((o) => o.Passport === 1)
        .reduce((sum, o) => sum + o.Cost, 0);
      open();
    },
    /** Liga/desliga a falha de coleta da Kick (barra de frescor em vermelho). */
    breakPoll: (value = true) => {
      breakPoll = !!value;
      open();
    },
    /** Liga/desliga a falha de entrega (resgates ficam pendentes na fila do admin). */
    breakDelivery: (value = true) => {
      breakDelivery = !!value;
    },
    reset: () => window.location.reload(),
  };

  setTimeout(() => {
    open();
    console.log(
      [
        "%c[mock] streamer pronto. Helpers disponíveis em window.nui:",
        "  nui.asAdmin()            // painel administrativo",
        "  nui.asStreamer()         // streamer aprovado (dashboard, ranking, loja)",
        "  nui.asCandidate()        // sem candidatura (formulário + guia)",
        "  nui.asPending()          // candidatura em análise",
        "  nui.asRejected()         // candidatura reprovada",
        "  nui.asChangePending()    // troca de canal em análise",
        "  nui.asChangeRejected()   // troca de canal reprovada",
        "  nui.setBalance(0)        // saldo da loja (0 = tudo bloqueado)",
        "  nui.breakPoll()          // falha de coleta na Kick",
        "  nui.breakDelivery()      // resgates ficam pendentes de entrega",
        "  nui.close()              // fecha o painel",
        "  nui.reset()              // restaura o seed",
      ].join("\n"),
      "font-weight:bold",
    );
  }, 50);
}
