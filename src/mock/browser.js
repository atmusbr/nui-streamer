/**
 * Mock do ambiente NUI para desenvolvimento no navegador.
 *
 * Simula GetParentResourceName, callbacks fetchNui, mensagens enviadas pelo
 * client, favicon e a cena atrás da interface. O gate duplo mantém este módulo
 * inativo no CEF e completamente fora do build de produção.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => "streamer";
  }

  const initialState = {
    users: [
      { Value: 101, Label: "João Silva" },
      { Value: 202, Label: "Maria Santos" },
      { Value: 303, Label: "Pedro Costa" },
      { Value: 404, Label: "Ana Pereira" },
    ],
    shop: {
      Points: 2450,
      Items: [
        {
          Id: 1,
          Name: "Veículo exclusivo",
          Description: "Resgate um veículo especial para usar na cidade.",
          Price: 1200,
          Remaining: 3,
        },
        {
          Id: 2,
          Name: "Caixa misteriosa",
          Description: "Uma seleção surpresa de itens e recompensas.",
          Price: 350,
          Remaining: null,
        },
        {
          Id: 3,
          Name: "Tag personalizada",
          Description: "Destaque seu nome com uma tag exclusiva.",
          Price: 800,
          Remaining: 0,
        },
      ],
    },
    ranking: [
      { Passport: 202, Name: "Maria Santos", Minutes: 985, Points: 2450 },
      { Passport: 101, Name: "João Silva", Minutes: 734, Points: 1980 },
      { Passport: 303, Name: "Pedro Costa", Minutes: 412, Points: 1320 },
      { Passport: 404, Name: "Ana Pereira", Minutes: 95, Points: 480 },
    ],
    streamers: [
      {
        Id: 1,
        Platform: "Twitch",
        Passport: 202,
        Name: "Maria Santos",
        Code: "mariasantos",
        Points: 2450,
        Online: true,
        Viewers: 387,
      },
      {
        Id: 2,
        Platform: "Kick",
        Passport: 101,
        Name: "João Silva",
        Code: "joaosilva",
        Points: 1980,
        Online: false,
        Viewers: 0,
      },
      {
        Id: 3,
        Platform: "Youtube",
        Passport: 303,
        Name: "Pedro Costa",
        Code: "pedrocosta",
        Points: 1320,
        Online: true,
        Viewers: 124,
      },
    ],
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));
  let state = clone(initialState);
  let themeCache = null;

  const getTheme = async () => {
    if (themeCache) return themeCache;
    try {
      const response = await realFetch(THEME_URL);
      themeCache = await response.json();
    } catch (error) {
      console.warn("[mock] falha ao buscar theme.json, usando defaults", error);
      themeCache = {};
    }
    return themeCache;
  };

  const callbacks = {
    Theme: () => getTheme(),
    Close: (body) => {
      console.log("[mock] Close", body);
      return {};
    },
    SearchUser: ({ Search = "" }) => {
      const query = String(Search).toLocaleLowerCase("pt-BR");
      return state.users.filter(
        (user) =>
          user.Label.toLocaleLowerCase("pt-BR").includes(query) ||
          String(user.Value).includes(query),
      );
    },
    ShopList: () => clone(state.shop),
    ShopBuy: ({ Id }) => {
      const item = state.shop.Items.find((entry) => entry.Id === Id);
      const available = item && (item.Remaining == null || item.Remaining > 0);
      if (!available || state.shop.Points < item.Price) return false;
      state.shop.Points -= item.Price;
      if (item.Remaining != null) item.Remaining -= 1;
      console.log("[mock] ShopBuy", { Id });
      return true;
    },
    Ranking: () => clone(state.ranking),
    List: () => clone(state.streamers),
    Add: ({ Platform, Passport, Code }) => {
      if (
        !Platform ||
        !Passport ||
        !Code ||
        state.streamers.some((entry) => entry.Passport === Passport)
      )
        return false;
      const user = state.users.find((entry) => entry.Value === Passport);
      if (!user) return false;
      state.streamers.push({
        Id: Math.max(0, ...state.streamers.map((entry) => entry.Id)) + 1,
        Platform,
        Passport,
        Name: user.Label,
        Code,
        Points: 0,
        Online: false,
        Viewers: 0,
      });
      console.log("[mock] Add", { Platform, Passport, Code });
      return true;
    },
    AdjustPoints: ({ Mode, Passport, Amount }) => {
      const streamer = state.streamers.find(
        (entry) => entry.Passport === Passport,
      );
      const amount = Number(Amount);
      if (!streamer || !Number.isFinite(amount) || amount <= 0) return false;
      streamer.Points =
        Mode === "Remove"
          ? Math.max(0, streamer.Points - amount)
          : streamer.Points + amount;
      console.log("[mock] AdjustPoints", { Mode, Passport, Amount: amount });
      return true;
    },
    Remove: ({ Id }) => {
      const index = state.streamers.findIndex((entry) => entry.Id === Id);
      if (index < 0) return false;
      state.streamers.splice(index, 1);
      console.log("[mock] Remove", { Id });
      return true;
    },
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:streamer|vrp|nui-fallback)\/([^/?#]+)$/.exec(
      url,
    );
    if (!match) return realFetch(input, init);

    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      /* Corpo não JSON: mantém objeto vazio. */
    }

    const handler = callbacks[match[1]];
    const data = handler ? await handler(body) : {};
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

  const send = (Action, Payload) =>
    window.postMessage({ Action, Payload }, "*");

  window.nui = {
    send,
    open: (isAdmin = true) => send("Open", { IsAdmin: isAdmin }),
    close: () => send("Close"),
    notify: (type, title, text) =>
      send("Notify", { Type: type, Title: title, Message: text }),
    reset: () => {
      state = clone(initialState);
      send("Open", { IsAdmin: true });
      console.log("[mock] estado restaurado");
    },
    state: () => clone(state),
  };

  const seed = () => {
    window.nui.open(true);
    console.log(
      [
        "%c[mock] Helpers de teste (window.nui):",
        "  nui.open(true)                                      // abre como admin",
        "  nui.open(false)                                     // abre como streamer",
        "  nui.close()                                         // fecha a NUI",
        "  nui.notify('verde', 'Título', 'Mensagem')           // toast",
        "  nui.reset()                                         // restaura os dados",
        "  nui.state()                                         // consulta o estado",
        "  nui.send('Evento', { chave: 'valor' })              // evento custom",
      ].join("\n"),
      "font-weight:bold",
    );
  };

  setTimeout(seed, 50);
}
