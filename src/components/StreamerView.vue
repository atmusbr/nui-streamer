<script setup>
/**
 * Visão do jogador. Três estados excludentes, decididos pelo que o servidor
 * mandou em `streamer:Data`:
 *
 *   1. já é streamer (tem canais aprovados) → dashboard com histórico
 *   2. candidatura pendente                 → aguardando análise
 *   3. sem candidatura ou reprovada         → formulário
 *
 * A ordem importa: um streamer aprovado que teve os canais removidos volta ao
 * formulário, e por isso o critério de "é streamer" são os canais, não a
 * candidatura.
 */
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import {
  panel,
  setData,
  isStreamer,
  hasPendingApplication,
  tierProgress,
  liveNow,
  scoreBlocker,
  pushDialog,
  popDialog,
} from "@stores/panel";
import { formatNumber, formatDuration, formatDateTime, formatRelative, platformColor } from "@utils/format";
import Textarea from "@components/Textarea.vue";
import ChannelFields from "@components/ChannelFields.vue";
import Container from "@components/Container.vue";
import Empty from "@components/Empty.vue";
import Dialog from "@components/Dialog.vue";
import ProgramGuide from "@components/ProgramGuide.vue";
import RankingView from "@components/RankingView.vue";
import ShopView from "@components/ShopView.vue";
import Ranking from "@icons/Ranking.vue";
import Shop from "@icons/Shop.vue";
import ViewersChart from "@components/ViewersChart.vue";
import FreshnessBar from "@components/FreshnessBar.vue";
import PlatformIcon from "@components/PlatformIcon.vue";
import Edit from "@icons/Edit.vue";
import Broadcast from "@icons/Broadcast.vue";
import Info from "@icons/Info.vue";
import Clock from "@icons/Clock.vue";
import Warning from "@icons/Warning.vue";
import Points from "@icons/Points.vue";
import Duration from "@icons/Duration.vue";
import Viewers from "@icons/Viewers.vue";
import Peak from "@icons/Peak.vue";
import Average from "@icons/Average.vue";
import Channels from "@icons/Channels.vue";
import Pause from "@icons/Pause.vue";

// Quando embutida numa aba do painel administrativo, a tela não desenha o próprio cabeçalho —
// senão duplicaria o título que o AdminView já mostra.
defineProps({
  embedded: { type: Boolean, default: false },
});

/**
 * A primeira aba muda de nome conforme o estado: quem ainda não foi aprovado vê
 * o formulário, e chamá-la de "Meu Canal" prometeria algo que ele não tem.
 * Ranking e Loja ficam abertos aos dois — é o que mostra ao candidato o que ele
 * ganha entrando no programa.
 */
const TABS = computed(() => [
  { key: "channel", label: isStreamer.value ? "Meu Canal" : "Candidatura", icon: Broadcast },
  { key: "ranking", label: "Ranking", icon: Ranking },
  { key: "shop", label: "Loja", icon: Shop },
]);

const form = reactive({ Channels: {}, Message: "" });
const sending = ref(false);
const selectedSession = ref(null);
const samples = ref([]);
const loadingSamples = ref(false);

// Reprovada: o jogador reenvia já com o que tinha preenchido antes. Só vale para a candidatura
// (Kind 0) — uma troca reprovada tem o próprio dialog, com os canais atuais como ponto de partida.
watch(
  () => panel.application,
  (application) => {
    form.Channels = {};
    if (application?.Status === 2 && (application.Kind ?? 0) === 0) {
      for (const entry of application.Channels || []) {
        form.Channels[entry.Platform] = entry.Identifier;
      }
      form.Message = application.Message || "";
    }
  },
  { immediate: true },
);

/**
 * Pedido de troca de canal. Reaproveita o mesmo endpoint da candidatura com
 * `Kind: 1` — o caminho é idêntico (envia, admin aprova ou reprova com motivo),
 * e o que muda é só o que a aprovação faz do outro lado.
 */
const changing = ref(false);
const changeForm = reactive({ Channels: {}, Message: "" });
const sendingChange = ref(false);

watch(changing, (value) => (value ? pushDialog() : popDialog()));

/** Pedido de troca aguardando análise (bloqueia um novo). */
const pendingChange = computed(
  () => panel.application?.Status === 0 && (panel.application?.Kind ?? 0) === 1,
);

/** Última troca reprovada, para mostrar o motivo e permitir refazer. */
const rejectedChange = computed(() =>
  panel.application?.Status === 2 && (panel.application?.Kind ?? 0) === 1 ? panel.application : null,
);

function openChange() {
  changeForm.Channels = {};
  changeForm.Message = "";

  // Parte dos canais atuais: quem troca a Twitch não deveria precisar redigitar a Kick para não
  // perdê-la — o pedido descreve o conjunto completo, e um campo vazio remove aquela plataforma.
  const source = rejectedChange.value ? rejectedChange.value.Channels : panel.channels;
  for (const entry of source || []) {
    changeForm.Channels[entry.Platform] = entry.Identifier;
  }

  changing.value = true;
}

async function submitChange() {
  const channels = Object.entries(changeForm.Channels)
    .map(([Platform, Identifier]) => ({ Platform, Identifier: (Identifier || "").trim() }))
    .filter((entry) => entry.Identifier !== "");

  if (channels.length === 0) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe pelo menos um canal." });
    return;
  }

  sendingChange.value = true;
  try {
    const response = await fetchNui("Apply", {
      Kind: 1,
      Channels: channels,
      Message: changeForm.Message,
    });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível enviar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    changing.value = false;
    setData(await fetchNui("Refresh", {}));
  } finally {
    sendingChange.value = false;
  }
}

// Relógio local: a duração de uma transmissão em andamento avança sem precisar
// consultar o servidor — só a audiência exige ida ao servidor.
const now = ref(Math.floor(Date.now() / 1000));

/** Sessão ao vivo conta o tempo decorrido; encerrada usa a duração gravada. */
function sessionDuration(session) {
  if (session.EndedAt) return session.DurationSeconds || 0;
  return Math.max(now.value - (session.StartedAt || now.value), 0);
}

/**
 * Agregados do dashboard. A base vem do servidor (`Stats`, calculado sobre TODO
 * o histórico), e a transmissão em curso é somada por cima.
 *
 * Somar a live aqui não é detalhe estético: `Stats` só conta sessões que já
 * pontuaram, e uma transmissão de horas ainda em andamento ficaria de fora —
 * era o que fazia o painel mostrar "0 transmissões" no meio de uma live.
 */
const totals = computed(() => {
  const stats = panel.stats || {};
  const live = liveNow.value;
  const ongoing = panel.sessions.filter((session) => !session.EndedAt);
  const ongoingSeconds = ongoing.reduce((sum, session) => sum + sessionDuration(session), 0);

  const windowSeconds = (stats.WindowSeconds || 0) + ongoingSeconds;
  const windowSessions = (stats.WindowSessions || 0) + ongoing.length;

  return {
    windowSessions,
    windowSeconds,
    sessions: (stats.Sessions || 0) + ongoing.length,
    seconds: (stats.Seconds || 0) + ongoingSeconds,
    peak: Math.max(stats.Peak || 0, live.peak),
    avgViewers: stats.AvgViewers || 0,
    days: stats.Days || 0,
    // Duração média recalculada com a live inclusa, em vez de usar a do servidor:
    // as duas metades precisam vir da mesma contagem ou o número não fecha.
    avgDuration: windowSessions > 0 ? Math.floor(windowSeconds / windowSessions) : 0,
    scorePerHour: stats.ScorePerHour || 0,
  };
});

/**
 * Multiplicador ativo agora, resolvido pelo SERVIDOR. A hora que vale é a dele, não a do
 * computador do jogador — que pode estar em outro fuso.
 */
const multiplier = computed(() => Number(panel.rules?.HourMultiplier) || 1);
const multiplierName = computed(() => panel.rules?.HourMultiplierName || "");

/** Estado ao vivo do canal desta sessão, para alimentar o gráfico em tempo real. */
function liveOf(session) {
  if (session.EndedAt) return null;
  return panel.channels.find((channel) => channel.Id === session.ChannelId) || null;
}

async function submit() {
  const channels = Object.entries(form.Channels)
    .map(([Platform, Identifier]) => ({ Platform, Identifier: (Identifier || "").trim() }))
    .filter((entry) => entry.Identifier !== "");

  if (channels.length === 0) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe pelo menos um canal." });
    return;
  }

  sending.value = true;
  try {
    const response = await fetchNui("Apply", { Kind: 0, Channels: channels, Message: form.Message });
    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível enviar." });
      return;
    }
    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    setData(await fetchNui("Refresh", {}));
  } finally {
    sending.value = false;
  }
}

async function openSession(session) {
  if (selectedSession.value?.Id === session.Id) {
    selectedSession.value = null;
    return;
  }

  selectedSession.value = session;
  loadingSamples.value = true;
  try {
    samples.value = (await fetchNui("Samples", session.Id)) || [];
  } finally {
    loadingSamples.value = false;
  }
}

// Atualização em tempo real enquanto o painel está aberto. Dois ritmos porque o
// custo é diferente: o relógio é local (1s, nenhuma requisição), e a audiência
// vem do servidor (10s). Ir ao servidor a cada segundo seria desperdício — a
// coleta na plataforma só acontece a cada 60s de qualquer forma.
let clockInterval = null;
let refreshInterval = null;

onMounted(() => {
  clockInterval = setInterval(() => {
    now.value = Math.floor(Date.now() / 1000);
  }, 1000);

  refreshInterval = setInterval(async () => {
    if (!panel.isOpen) return;

    setData(await fetchNui("Refresh", {}));

    // Só a sessão ao vivo tem amostras novas; uma encerrada não muda mais.
    if (selectedSession.value && !selectedSession.value.EndedAt) {
      samples.value = (await fetchNui("Samples", selectedSession.value.Id)) || [];
    }
  }, 10000);
});

onUnmounted(() => {
  clearInterval(clockInterval);
  clearInterval(refreshInterval);
});
</script>

<template>
  <div class="size-full flex flex-col gap-6 overflow-hidden">
    <div class="flex items-center gap-4 shrink-0">
      <div v-if="!embedded" class="flex items-center gap-3">
        <div
          :class="[
            'size-11 min-w-11 rounded-lg flex items-center justify-center ring-1',
            theme.grayscale
              ? 'bg-white/10 text-white ring-white/20'
              : 'bg-main/10 text-main ring-main/20',
          ]"
        >
          <Broadcast class="size-5" />
        </div>
        <div>
          <h1 class="text-lg font-bold leading-4">STREAMERS</h1>
          <span class="text-xs text-white/40 font-bold leading-4">PROGRAMA DE PARCEIROS</span>
        </div>
      </div>

      <nav class="flex items-center gap-2 ml-auto">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          type="button"
          :class="[
            'flex items-center gap-2 py-2.5 px-4 rounded-md text-sm font-bold transition-colors',
            panel.streamerScreen === tab.key
              ? theme.grayscale
                ? 'bg-white text-from'
                : 'bg-main text-mainText'
              : 'text-white/50 bg-white/5 hover:bg-white/10 hover:text-white',
          ]"
          @click="panel.streamerScreen = tab.key"
        >
          <component :is="tab.icon" class="size-4 min-w-4" />
          <span>{{ tab.label }}</span>
        </button>
      </nav>
    </div>

    <!-- Troca de aba com fade curto e `out-in`, igual ao painel administrativo. As chaves são
         obrigatórias: sem elas o Vue reaproveitaria o elemento e não haveria transição. -->
    <Transition name="fade-fast" mode="out-in">
    <RankingView v-if="panel.streamerScreen === 'ranking'" key="ranking" />
    <ShopView v-else-if="panel.streamerScreen === 'shop'" key="shop" />

    <div v-else key="channel" class="flex-1 flex flex-col gap-6 overflow-hidden">
    <!-- 1. Dashboard do streamer aprovado -->
    <template v-if="isStreamer">
      <!-- Faixa ao vivo: SOMA dos canais no ar. Só aparece com dois ou mais, porque com um só ela
           repetiria número por número a linha daquela transmissão, logo abaixo — e a linha já traz
           tudo isso mais a média. Com dois canais é o único lugar que mostra o total. -->
      <div
        v-if="liveNow.channels > 1"
        class="shrink-0 flex items-center gap-6 py-3 px-5 rounded-md ring-1 ring-emerald-400/20 bg-emerald-400/10"
      >
        <span class="flex items-center gap-2 text-sm font-bold text-emerald-400">
          <span class="size-2 min-w-2 rounded-full bg-emerald-400 animate-pulse" />
          AO VIVO
        </span>
        <!-- Ícone + número no lugar de "3.103 espectadores agora": a faixa tem cinco métricas
             lado a lado, e escrever o rótulo de cada uma virava uma frase longa que empurrava as
             últimas para fora. O tooltip guarda a legenda para quem precisar. -->
        <span v-tooltip="'Espectadores somados em todos os canais agora'" class="flex items-center gap-2 text-sm">
          <Viewers class="size-4 min-w-4 text-emerald-400" />
          <b>{{ formatNumber(liveNow.viewers) }}</b>
        </span>
        <span v-tooltip="'Tempo desde o início da transmissão'" class="flex items-center gap-2 text-sm">
          <Duration class="size-4 min-w-4 text-emerald-400" />
          <b>{{ formatDuration(Math.max(now - liveNow.startedAt, 0)) }}</b>
        </span>
        <span v-tooltip="'Maior audiência simultânea desta transmissão'" class="flex items-center gap-2 text-sm">
          <Peak class="size-4 min-w-4 text-emerald-400" />
          <b>{{ formatNumber(liveNow.peak) }}</b>
        </span>
        <span v-tooltip="'Pontos acumulados nesta transmissão'" class="flex items-center gap-2 text-sm">
          <Points class="size-4 min-w-4 text-emerald-400" />
          <b>{{ formatNumber(liveNow.score) }}</b>
        </span>
        <span
          v-if="multiplier > 1"
          v-tooltip="`Cada minuto agora vale ${multiplier}x${multiplierName ? ` — faixa ${multiplierName}` : ''}`"
          class="flex items-center gap-2 py-1 px-2.5 rounded-md text-sm font-bold bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/25 ml-auto"
        >
          <Points class="size-4 min-w-4" />
          <span>{{ multiplier }}× agora</span>
        </span>

        <span
          v-tooltip="'Canais transmitindo ao mesmo tempo'"
          :class="[
            'flex items-center gap-2 text-sm text-white/50',
            multiplier > 1 ? '' : 'ml-auto',
          ]"
        >
          <Channels class="size-4 min-w-4" />
          <b>{{ liveNow.channels }}</b>
        </span>
      </div>

      <div class="stagger grid grid-cols-8 gap-2 shrink-0">
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Pontuação</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(panel.score) }}</p>
          <p class="text-xs text-white/40">últimos {{ panel.tierWindowDays }} dias</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Nível</p>
          <p class="text-xl font-semibold mt-0.5">{{ panel.tierName || "-" }}</p>
          <p v-if="tierProgress.next" class="text-xs text-white/40">
            +{{ formatNumber(tierProgress.needed) }} pro {{ tierProgress.name }}
          </p>
          <p v-else class="text-xs text-white/40">nível máximo</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Transmissões</p>
          <p class="text-xl font-semibold mt-0.5">{{ totals.windowSessions }}</p>
          <p class="text-xs text-white/40">{{ totals.sessions }} no histórico</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Tempo no ar</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatDuration(totals.windowSeconds) }}</p>
          <p class="text-xs text-white/40">{{ formatDuration(totals.seconds) }} total</p>
        </div>

        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Maior pico</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(totals.peak) }}</p>
          <p class="text-xs text-white/40">espectadores</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Público médio</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(totals.avgViewers) }}</p>
          <p class="text-xs text-white/40">pelo tempo no ar</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Duração média</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatDuration(totals.avgDuration) }}</p>
          <p class="text-xs text-white/40">em {{ totals.days }} dias</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Pontos/hora</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(totals.scorePerHour) }}</p>
          <p class="text-xs text-white/40">média do histórico</p>
        </div>
      </div>

      <div v-if="tierProgress.next" class="h-1 rounded-full bg-white/10 overflow-hidden shrink-0">
        <div
          :class="['h-full rounded-full transition-all duration-500', theme.grayscale ? 'bg-white' : 'bg-main']"
          :style="{ width: `${Math.round(tierProgress.ratio * 100)}%` }"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <span
          v-for="channel in panel.channels"
          :key="channel.Id"
          :class="['flex items-center gap-2 py-1.5 px-3 rounded-md text-sm ring-1', platformColor(channel.Platform)]"
        >
          <PlatformIcon :platform="channel.Platform" class="size-4 min-w-4" />
          <span
            :class="[
              'size-2 min-w-2 rounded-full',
              channel.Online ? 'bg-emerald-400 animate-pulse' : 'bg-white/25',
            ]"
          />
          <span class="font-semibold">{{ channel.Identifier }}</span>
          <!-- Só identidade e estado. As métricas do canal ao vivo saíram daqui: um canal no ar
               tem exatamente uma transmissão na lista abaixo, e ela já mostra os mesmos números. -->
          <Pause
            v-if="!channel.Enabled"
            v-tooltip="'Coleta pausada por um administrador'"
            class="size-3.5 min-w-3.5 opacity-70"
          />
        </span>

        <span
          v-if="pendingChange"
          class="py-1.5 px-3 rounded-md text-sm ring-1 ring-amber-400/20 bg-amber-400/10 text-amber-400"
        >
          Troca de canal em análise
        </span>
        <button
          v-else
          type="button"
          class="flex items-center gap-2 py-1.5 px-3 rounded-md text-sm text-white/50 bg-white/5 ring-1 ring-white/10 hover:bg-white/10 hover:text-white transition-colors"
          @click="openChange"
        >
          <Edit class="size-3.5 min-w-3.5" />
          <span>Trocar canal</span>
        </button>
      </div>

      <div
        v-if="rejectedChange"
        class="py-2 px-4 rounded-md ring-1 ring-red-500/20 bg-red-500/10 shrink-0 text-xs"
      >
        <span class="font-semibold text-red-400">Troca de canal reprovada</span>
        <span class="text-white/60"> · {{ rejectedChange.ReviewNote }}</span>
      </div>

      <div class="flex-1 flex gap-5 overflow-hidden">
        <div class="flex-1 flex flex-col gap-2 overflow-hidden">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40 shrink-0 flex items-center gap-1.5">
            Minhas transmissões
            <!-- Regra nova e não óbvia: sem dizer em algum lugar, o streamer veria a pontuação parar
                 sem motivo aparente ao sair da cidade. Como não muda nunca, um ícone basta. -->
            <Info
              v-tooltip="'A coleta só acontece enquanto você está conectado na cidade'"
              class="size-3.5 min-w-3.5 text-white/25"
            />
          </p>

          <Empty v-if="panel.sessions.length === 0" text="Nenhuma transmissão registrada ainda." />
          <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-2">
            <div
              v-for="session in panel.sessions"
              :key="session.Id"
              class="rounded-md ring-1 ring-white/5 bg-white/5 overflow-hidden"
            >
              <button
                type="button"
                class="w-full flex items-center gap-3 py-3 px-5 text-left hover:bg-white/5 transition-colors"
                @click="openSession(session)"
              >
                <span
                  v-tooltip="session.Platform"
                  :class="[
                    'size-7 min-w-7 rounded flex items-center justify-center ring-1 shrink-0',
                    platformColor(session.Platform),
                  ]"
                >
                  <PlatformIcon :platform="session.Platform" class="size-4" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-semibold truncate">
                    {{ session.Title || "Transmissão sem título" }}
                  </p>
                  <p class="text-xs text-white/40">
                    {{ formatDateTime(session.StartedAt) }}
                    <span v-if="session.Game">· {{ session.Game }}</span>
                    <span v-if="!session.EndedAt" class="text-emerald-400">· ao vivo agora</span>
                  </p>
                </div>
                <div class="flex items-center gap-4 text-xs text-white/60 shrink-0">
                  <span
                    v-if="!session.EndedAt"
                    v-tooltip="'Espectadores agora'"
                    class="flex items-center gap-1.5 font-bold text-emerald-400"
                  >
                    <span class="size-1.5 min-w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {{ formatNumber(session.Viewers) }}
                  </span>
                  <span v-tooltip="'Duração'" class="flex items-center gap-1.5">
                    <Duration class="size-3.5" />{{ formatDuration(sessionDuration(session)) }}
                  </span>
                  <span v-tooltip="'Pico de espectadores'" class="flex items-center gap-1.5">
                    <Peak class="size-3.5" />{{ formatNumber(session.PeakViewers) }}
                  </span>
                  <span v-tooltip="'Média de espectadores'" class="flex items-center gap-1.5">
                    <Average class="size-3.5" />{{ formatNumber(session.AvgViewers) }}
                  </span>
                  <span
                    v-tooltip="scoreBlocker(session, sessionDuration(session)) || 'Pontuação'"
                    :class="[
                      'flex items-center gap-1.5 font-bold',
                      session.Counted ? (theme.grayscale ? 'text-white' : 'text-main') : 'text-white/25',
                    ]"
                  >
                    <Points class="size-3.5" />{{ formatNumber(session.Score) }}
                  </span>
                </div>
              </button>

              <Transition name="fade-fast">
                <div v-if="selectedSession?.Id === session.Id" class="px-5 pb-4">
                  <p v-if="loadingSamples" class="text-xs text-white/40">Carregando audiência…</p>
                  <ViewersChart v-else :samples="samples" :live="liveOf(session)" />
                </div>
              </Transition>
            </div>
          </div>
        </div>

        <!-- Coluna à direita em vez de faixa horizontal: os lançamentos são poucos e curtos, e
             empilhados em largura total roubavam da lista ao lado a altura que ela usa de verdade. -->
        <div v-if="panel.adjustments.length > 0" class="w-72 shrink-0 flex flex-col gap-2 overflow-hidden">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40 shrink-0">
            Ajustes da administração
          </p>
          <div class="flex-1 overflow-y-auto scrollbar-hide space-y-1.5">
            <div
              v-for="entry in panel.adjustments"
              :key="entry.Id"
              class="py-2 px-3 rounded-md ring-1 ring-white/5 bg-white/5"
            >
              <p class="flex items-center justify-between gap-2 text-xs">
                <b :class="entry.Score > 0 ? 'text-emerald-400' : 'text-red-400'">
                  {{ entry.Score > 0 ? "+" : "" }}{{ formatNumber(entry.Score) }}
                </b>
                <span class="text-white/30 truncate">
                  {{ entry.CreatedByName }} · {{ formatRelative(entry.CreatedAt) }}
                </span>
              </p>
              <p class="text-xs text-white/40 mt-1 leading-relaxed">{{ entry.Reason }}</p>
            </div>
          </div>
        </div>
      </div>

      <FreshnessBar :updated-at="panel.updatedAt" :polls="panel.polls" />
    </template>

    <!-- 2. Candidatura em análise -->
    <div v-else-if="hasPendingApplication" class="flex-1 flex gap-6 overflow-hidden">
      <div class="w-[26rem] shrink-0 flex flex-col gap-3 overflow-hidden">
        <Container class="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center overflow-y-auto scrollbar-hide">
          <div
            :class="[
              'size-14 rounded-full flex items-center justify-center',
              theme.grayscale ? 'bg-white/10 text-white' : 'bg-main/10 text-main',
            ]"
          >
            <Clock class="size-7" />
          </div>
          <div>
            <p class="font-bold">Candidatura em análise</p>
            <p class="text-sm text-white/40 mt-1">
              Enviada {{ formatRelative(panel.application.CreatedAt) }}. Você recebe um aviso assim que houver resposta — não precisa manter o painel aberto.
            </p>
          </div>

          <!-- O que foi enviado. Sem isto, quem se candidatou dias atrás não tem como conferir se digitou
               certo, e o único caminho seria perguntar a um administrador. -->
          <div class="w-full space-y-1.5 pt-2">
            <div
              v-for="entry in panel.application.Channels"
              :key="`${entry.Platform}-${entry.Identifier}`"
              class="flex items-center gap-2.5 py-2 px-3 rounded-md bg-white/5 text-sm"
            >
              <span
                :class="['size-6 min-w-6 rounded flex items-center justify-center ring-1', platformColor(entry.Platform)]"
              >
                <PlatformIcon :platform="entry.Platform" class="size-3.5" />
              </span>
              <span class="truncate">{{ entry.Identifier }}</span>
            </div>
          </div>

          <p
            v-if="panel.application.Message"
            class="w-full text-xs text-white/40 italic leading-relaxed text-left py-3 px-4 rounded-md bg-white/5"
          >
            "{{ panel.application.Message }}"
          </p>
        </Container>
      </div>

      <div class="flex-1 min-w-0 overflow-hidden">
        <ProgramGuide />
      </div>
    </div>

    <!-- 3. Formulário (primeira candidatura ou reenvio após reprovação) -->
    <!-- Duas colunas: o formulário são três campos e sobrava meia tela vazia. À direita fica a
         explicação do programa, que é justamente o que falta para quem nunca se candidatou. -->
    <div v-else class="flex-1 flex gap-6 overflow-hidden">
      <div class="w-[26rem] shrink-0 flex flex-col gap-3 overflow-hidden">
        <!-- Mesmo cartão da tela de análise, e ele envolve a coluna inteira: aviso, campos e botão.
             Só o miolo rola — o botão fica ancorado no rodapé do cartão, no lugar onde estaria de
             qualquer jeito, sem depender de a pessoa rolar até o fim para achá-lo. -->
        <Container class="flex-1 flex flex-col gap-3 p-5 overflow-hidden">
          <!-- Reprovada: o motivo fica acima do formulário, senão a pessoa reenviaria a mesma coisa
               e seria reprovada pela mesma razão. -->
          <div
            v-if="panel.application?.Status === 2"
            class="flex items-start gap-2.5 py-3 px-4 rounded-md bg-red-500/10 ring-1 ring-red-500/20 shrink-0"
          >
            <Warning class="size-4 min-w-4 mt-0.5 text-red-400" />
            <div class="min-w-0">
              <p class="text-sm font-semibold text-red-400">Candidatura reprovada</p>
              <p class="text-xs text-white/50 mt-0.5 leading-relaxed">{{ panel.application.ReviewNote }}</p>
            </div>
          </div>

          <div class="flex-1 flex flex-col gap-3 overflow-y-auto scrollbar-hide">
            <ChannelFields v-model="form.Channels" />

            <Textarea
              v-model="form.Message"
              label="Conte sobre suas transmissões"
              placeholder="Quando você transmite, com que frequência, público que alcança..."
              :rows="4"
              :max="500"
            />
          </div>

          <button
            type="button"
            :disabled="sending"
            :class="[
              'w-full py-3 rounded-md text-sm font-bold transition-colors disabled:opacity-50 shrink-0',
              theme.grayscale ? 'bg-white text-from hover:bg-white/90' : 'bg-main text-mainText hover:bg-mainHover',
            ]"
            @click="submit"
          >
            {{ sending ? "Enviando..." : "Enviar candidatura" }}
          </button>
        </Container>
      </div>

      <div class="flex-1 min-w-0 overflow-hidden">
        <ProgramGuide />
      </div>
    </div>
    </div>
    </Transition>

    <Dialog
      :show="changing"
      title="Solicitar troca de canal"
      :icon="Edit"
      confirm-text="Enviar pedido"
      :loading="sendingChange"
      @close="changing = false"
      @confirm="submitChange"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          Informe como seus canais devem ficar. Um administrador precisa aprovar a troca — até lá,
          os canais atuais continuam sendo monitorados.
        </p>

        <ChannelFields v-model="changeForm.Channels" />

        <Textarea
          v-model="changeForm.Message"
          label="Motivo (opcional)"
          placeholder="Por que está trocando de canal?"
          :rows="3"
          :max="500"
        />

        <small class="block text-white/40 text-xs px-1">
          Deixar um campo vazio remove aquela plataforma. O histórico de transmissões é preservado.
        </small>
      </div>
    </Dialog>
  </div>
</template>
