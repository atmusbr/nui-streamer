<script setup>
/**
 * Visão administrativa: fila de candidaturas, monitoramento ao vivo e lista de
 * streamers. As configurações ficam num dialog aberto pela engrenagem, mesmo
 * padrão dos demais painéis do projeto.
 *
 * "Ao Vivo" se atualiza sozinho porque o estado das transmissões vive em
 * memória no servidor (não há state bag aqui) — uma consulta a cada 10s
 * enquanto a aba está aberta é barata e mantém a tela fiel.
 */
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { panel, setData, scoreBlocker, pushDialog, popDialog } from "@stores/panel";
import { formatNumber, formatDuration, formatDateTime, formatRelative, platformColor } from "@utils/format";
import openUrl from "@utils/openUrl";
import FreshnessBar from "@components/FreshnessBar.vue";
import PlatformIcon from "@components/PlatformIcon.vue";
import Empty from "@components/Empty.vue";
import Input from "@components/Input.vue";
import Textarea from "@components/Textarea.vue";
import ChannelFields from "@components/ChannelFields.vue";
import SearchInput from "@components/SearchInput.vue";
import Dialog from "@components/Dialog.vue";
import ActionButton from "@components/ActionButton.vue";
import SettingsDialog from "@components/SettingsDialog.vue";
import ViewersChart from "@components/ViewersChart.vue";
import StreamerView from "@components/StreamerView.vue";
import ShopAdmin from "@components/ShopAdmin.vue";
import Shop from "@icons/Shop.vue";
import Broadcast from "@icons/Broadcast.vue";
import Inbox from "@icons/Inbox.vue";
import Play from "@icons/Play.vue";
import Trophy from "@icons/Trophy.vue";
import Points from "@icons/Points.vue";
import Duration from "@icons/Duration.vue";
import Viewers from "@icons/Viewers.vue";
import Peak from "@icons/Peak.vue";
import Average from "@icons/Average.vue";
import Pause from "@icons/Pause.vue";
import Away from "@icons/Away.vue";
import Exchange from "@icons/Exchange.vue";
import Flask from "@icons/Flask.vue";
import Check from "@icons/Check.vue";
import Close from "@icons/Close.vue";
import Trash from "@icons/Trash.vue";
import Warning from "@icons/Warning.vue";
import Edit from "@icons/Edit.vue";
import Plus from "@icons/Plus.vue";
import Eye from "@icons/Eye.vue";
import SettingsIcon from "@icons/Settings.vue";

// "Meu Canal" existe porque o admin também é jogador: sem ela, quem tem permissão administrativa
// nunca alcançaria o próprio formulário de candidatura nem o próprio histórico.
const TABS = [
  { key: "applications", label: "Candidaturas", icon: Inbox },
  { key: "live", label: "Ao Vivo", icon: Play },
  { key: "streamers", label: "Streamers", icon: Trophy },
  { key: "shop", label: "Loja", icon: Shop },
  { key: "mine", label: "Meu Canal", icon: Broadcast },
];

const applications = ref([]);
const live = ref([]);
const polls = ref([]);
const liveUpdatedAt = ref(0);
const streamers = ref([]);
const search = ref("");
const showSettings = ref(false);

// Relógio local: a duração de uma transmissão em curso avança sozinha, sem custar
// requisição — só a audiência precisa vir do servidor.
const now = ref(Math.floor(Date.now() / 1000));

const reviewing = ref(null);
const reviewApprove = ref(true);
const reviewNote = ref("");
const savingReview = ref(false);

const simulating = ref(null);
const simulateViewers = ref(50);
const savingSimulation = ref(false);

const removing = ref(null);
const savingRemove = ref(false);

const editing = ref(null);
const editIdentifier = ref("");
const savingEdit = ref(false);

// Cadastro manual, para quem entra no programa fora da fila de candidaturas.
const adding = ref(false);
const addForm = reactive({ Passport: "", Channels: {} });
const savingAdd = ref(false);

// Ajuste manual de pontos — crédito ou débito, sempre com motivo.
const adjusting = ref(null);
const adjustForm = reactive({ Score: 500, Reason: "" });
const savingAdjust = ref(false);
const adjustments = ref([]);

const selectedStreamer = ref(null);
const sessions = ref([]);
const selectedSession = ref(null);
const samples = ref([]);

let liveInterval = null;
let clockInterval = null;

const filteredStreamers = computed(() => {
  const q = search.value.toLowerCase().trim();
  return streamers.value.filter(
    (item) => !q || item.Name.toLowerCase().includes(q) || String(item.Passport).includes(q),
  );
});

const pendingCount = computed(() => applications.value.length);

/**
 * A aba separa quem está no ar de quem não está. Misturados, os dois davam uma
 * grade de alturas irregulares (o card ao vivo tem métricas e título; o offline
 * só nome) e o que mais importa — as transmissões em curso — ficava perdido no
 * meio de canais parados.
 */
const onlineChannels = computed(() => live.value.filter((channel) => channel.Online));
const offlineChannels = computed(() => live.value.filter((channel) => !channel.Online));

/** Resumo do monitoramento — derivado da lista, sem custo extra de servidor. */
const liveSummary = computed(() => {
  const online = live.value.filter((channel) => channel.Online);

  return {
    channels: live.value.length,
    enabled: live.value.filter((channel) => channel.Enabled).length,
    online: online.length,
    streamers: new Set(online.map((channel) => channel.Passport)).size,
    viewers: online.reduce((sum, channel) => sum + (channel.Viewers || 0), 0),
    peak: online.reduce((max, channel) => Math.max(max, channel.PeakViewers || 0), 0),
    simulated: live.value.filter((channel) => channel.Simulated).length,
  };
});

// Candidaturas e streamers vêm direto do banco, não de coleta externa: a idade
// relevante é a da resposta, e carimbá-la na chegada é fiel o bastante. O estado
// ao vivo é o único que precisa do carimbo do servidor, porque lá o dado pode ser
// bem mais velho que a resposta.
const listUpdatedAt = ref(0);

function stamp() {
  listUpdatedAt.value = Math.floor(Date.now() / 1000);
}

// Tabela Lua vazia serializa como `{}`, não `[]`: sem normalizar, uma lista vazia
// chegaria como objeto e o primeiro `.filter` da tela quebraria.
const asArray = (value) => (Array.isArray(value) ? value : []);

async function loadApplications() {
  applications.value = asArray(await fetchNui("Applications", 0));
  stamp();
}
async function loadLive() {
  const response = (await fetchNui("Live", {})) || {};
  live.value = asArray(response.Channels);
  polls.value = asArray(response.Polls);
  liveUpdatedAt.value = response.UpdatedAt || 0;
}
async function loadStreamers() {
  streamers.value = asArray(await fetchNui("Streamers", {}));

  // Mantém o detalhe aberto em sincronia: sem isso, o histórico expandido de um
  // streamer congelava no instante do clique enquanto o resto da tela avançava.
  if (selectedStreamer.value) {
    sessions.value = asArray(await fetchNui("Sessions", selectedStreamer.value.Passport));

    // Só a sessão ao vivo ganha amostras novas; uma encerrada não muda mais.
    if (selectedSession.value && !selectedSession.value.EndedAt) {
      samples.value = asArray(await fetchNui("Samples", selectedSession.value.Id));
    }
  }

  stamp();
}

/**
 * Estado ao vivo do canal desta sessão, para o gráfico acompanhar em tempo real.
 *
 * Procura nas duas fontes porque cada aba carrega uma: "Ao Vivo" preenche `live`,
 * "Streamers" traz os canais dentro de cada streamer. Sem as duas, o gráfico
 * ficaria sem ponto atual dependendo de por onde o admin chegou.
 */
function liveOf(session) {
  if (session.EndedAt) return null;

  const owner = streamers.value.find((item) => item.Passport === selectedStreamer.value?.Passport);
  const pool = [...(owner?.Channels || []), ...live.value];

  return pool.find((channel) => channel.Id === session.ChannelId) || null;
}

watch(
  () => panel.screen,
  (screen) => {
    if (screen === "applications") loadApplications();
    if (screen === "live") loadLive();
    if (screen === "streamers") loadStreamers();
  },
);

watch(showSettings, (value) => (value ? pushDialog() : popDialog()));
watch(reviewing, (value) => (value ? pushDialog() : popDialog()));
watch(simulating, (value) => (value ? pushDialog() : popDialog()));
watch(removing, (value) => (value ? pushDialog() : popDialog()));
watch(editing, (value) => (value ? pushDialog() : popDialog()));
watch(adding, (value) => (value ? pushDialog() : popDialog()));
watch(adjusting, (value) => (value ? pushDialog() : popDialog()));

function openReview(application, approve) {
  reviewing.value = application;
  reviewApprove.value = approve;
  reviewNote.value = "";
}

async function confirmReview() {
  savingReview.value = true;
  try {
    const response = await fetchNui("Review", {
      Id: reviewing.value.Id,
      Approved: reviewApprove.value,
      Note: reviewNote.value,
    });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível concluir." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    reviewing.value = null;
    await loadApplications();
    // O admin pode ter aprovado a si mesmo; o payload de abertura reflete isso.
    setData(await fetchNui("Refresh", {}));
  } finally {
    savingReview.value = false;
  }
}

async function toggleChannel(channel) {
  const response = await fetchNui("ToggleChannel", { Id: channel.Id, Enabled: !channel.Enabled });
  if (!response?.Success) {
    notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível alterar." });
    return;
  }
  await loadLive();
}

/** Abre a transmissão no navegador do sistema (ou copia o link, se não der). */
async function watchChannel(channel) {
  const result = await openUrl(channel.Url);

  if (result === "copied") {
    notify({ type: "amarelo", title: "Link copiado", text: channel.Url });
  } else if (result === "failed") {
    notify({ type: "vermelho", title: "Atenção", text: "Não foi possível abrir o endereço." });
  }
}

function openEdit(channel) {
  editing.value = channel;
  editIdentifier.value = channel.Identifier;
}

function openAdjust(streamer) {
  adjusting.value = streamer;
  adjustForm.Score = 500;
  adjustForm.Reason = "";
}

async function confirmAdjust() {
  savingAdjust.value = true;
  try {
    const response = await fetchNui("Adjust", {
      Passport: adjusting.value.Passport,
      Score: adjustForm.Score,
      Reason: adjustForm.Reason,
    });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível ajustar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    adjusting.value = null;
    await loadStreamers();
  } finally {
    savingAdjust.value = false;
  }
}

function openAdd() {
  addForm.Passport = "";
  addForm.Channels = {};
  adding.value = true;
}

async function confirmAdd() {
  const channels = Object.entries(addForm.Channels)
    .map(([Platform, Identifier]) => ({ Platform, Identifier: (Identifier || "").trim() }))
    .filter((entry) => entry.Identifier !== "");

  if (channels.length === 0) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe pelo menos um canal." });
    return;
  }

  savingAdd.value = true;
  try {
    const response = await fetchNui("AddStreamer", { Passport: addForm.Passport, Channels: channels });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível cadastrar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    adding.value = false;
    // O cadastro cria canais e pode encerrar uma candidatura pendente: as três listas mudam.
    await Promise.all([loadStreamers(), loadLive(), loadApplications()]);
  } finally {
    savingAdd.value = false;
  }
}

async function confirmEdit() {
  savingEdit.value = true;
  try {
    const response = await fetchNui("EditChannel", {
      Id: editing.value.Id,
      Identifier: editIdentifier.value,
    });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível alterar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    editing.value = null;
    await Promise.all([loadLive(), loadStreamers()]);
  } finally {
    savingEdit.value = false;
  }
}

function openSimulate(channel) {
  simulating.value = channel;
  simulateViewers.value = channel.Viewers || 50;
}

async function confirmSimulate(online) {
  savingSimulation.value = true;
  try {
    const response = await fetchNui("Simulate", {
      Id: simulating.value.Id,
      Online: online,
      Viewers: simulateViewers.value,
    });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível simular." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: online ? "Simulação ligada." : "Simulação encerrada." });
    simulating.value = null;
    await loadLive();
  } finally {
    savingSimulation.value = false;
  }
}

async function confirmRemove() {
  savingRemove.value = true;
  try {
    const response = await fetchNui("RemoveChannel", { Id: removing.value.Id });
    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível remover." });
      return;
    }
    notify({ type: "verde", title: "Tudo certo", text: "Canal removido." });
    removing.value = null;
    await Promise.all([loadLive(), loadStreamers()]);
  } finally {
    savingRemove.value = false;
  }
}

async function openStreamer(streamer) {
  if (selectedStreamer.value?.Passport === streamer.Passport) {
    selectedStreamer.value = null;
    return;
  }
  selectedStreamer.value = streamer;
  selectedSession.value = null;
  sessions.value = asArray(await fetchNui("Sessions", streamer.Passport));
  adjustments.value = asArray(await fetchNui("Adjustments", streamer.Passport));
}

async function openSession(session) {
  if (selectedSession.value?.Id === session.Id) {
    selectedSession.value = null;
    return;
  }
  selectedSession.value = session;
  samples.value = asArray(await fetchNui("Samples", session.Id));
}

onMounted(() => {
  loadApplications();

  clockInterval = setInterval(() => {
    now.value = Math.floor(Date.now() / 1000);
  }, 1000);

  // Recarrega só a aba visível — carregar as três a cada ciclo seria consulta
  // desperdiçada. A aba "Meu Canal" tem o próprio ciclo, dentro do StreamerView.
  liveInterval = setInterval(() => {
    if (!panel.isOpen) return;
    if (panel.screen === "live") loadLive();
    else if (panel.screen === "applications") loadApplications();
    else if (panel.screen === "streamers") loadStreamers();
  }, 10000);
});

onUnmounted(() => {
  clearInterval(liveInterval);
  clearInterval(clockInterval);
});
</script>

<template>
  <div class="size-full flex flex-col gap-5 overflow-hidden">
    <div class="flex items-start justify-between gap-4 shrink-0">
      <div class="flex items-center gap-3">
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
          <span class="text-xs text-white/40 font-bold leading-4">PAINEL ADMINISTRATIVO</span>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <nav class="flex items-center gap-2">
          <button
            v-for="tab in TABS"
            :key="tab.key"
            type="button"
            :class="[
              'flex items-center gap-2 py-2.5 px-4 rounded-md text-sm font-bold transition-colors',
              panel.screen === tab.key
                ? theme.grayscale
                  ? 'bg-white text-from'
                  : 'bg-main text-mainText'
                : 'text-white/50 bg-white/5 hover:bg-white/10 hover:text-white',
            ]"
            @click="panel.screen = tab.key"
          >
            <component :is="tab.icon" class="size-4 min-w-4" />
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.key === 'applications' && pendingCount > 0"
              class="py-0.5 px-1.5 rounded text-xs bg-red-500 text-white"
            >
              {{ pendingCount }}
            </span>
          </button>
        </nav>
        <ActionButton
          type="primary"
          size="md"
          :icon="SettingsIcon"
          tooltip="Configurações"
          @click="showSettings = true"
        />
      </div>
    </div>

    <!-- Troca de aba com fade curto e `out-in`: sem isso o conteúdo pula de uma tela para outra
         no mesmo quadro. Mesmo padrão do garages e do crafting. Cada ramo precisa de :key porque
         todos são <div> — sem chave o Vue reaproveitaria o elemento e não haveria transição. -->
    <Transition name="fade-fast" mode="out-in">
    <!-- CANDIDATURAS -->
    <div
      v-if="panel.screen === 'applications'"
      key="applications"
      class="stagger flex-1 flex flex-col gap-3 overflow-hidden"
    >
      <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide">
        <Empty v-if="applications.length === 0" text="Nenhum pedido pendente." />

        <!-- Uma linha por pedido, em colunas fixas: identidade, canais e ações. Empilhado, o
             conteúdo ocupava um terço da largura e deixava o resto vazio, e cards com e sem
             mensagem tinham alturas diferentes. -->
        <div v-else class="space-y-2">
          <div
            v-for="application in applications"
            :key="application.Id"
            class="flex items-stretch rounded-md ring-1 ring-white/5 bg-white/5 overflow-hidden"
          >
            <!-- Faixa de cor pelo tipo: é a diferença que mais muda a decisão do admin, e um
                 ícone pequeno ao lado do nome passava batido. -->
            <div
              :class="[
                'w-1 shrink-0',
                application.Kind === 1 ? 'bg-amber-400/60' : theme.grayscale ? 'bg-white/40' : 'bg-main/60',
              ]"
            />

            <div class="flex-1 min-w-0 flex items-center gap-5 py-3 px-5">
              <div class="w-60 shrink-0 min-w-0">
                <p class="text-sm font-semibold flex items-center gap-2">
                  <span class="truncate">{{ application.Name }}</span>
                  <span
                    v-if="application.Kind === 1"
                    class="shrink-0 flex items-center gap-1 py-0.5 px-1.5 rounded text-[0.6rem] font-bold bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/20"
                  >
                    <Exchange class="size-3 min-w-3" />
                    TROCA
                  </span>
                </p>
                <p class="text-xs text-white/40 truncate">
                  #{{ application.Passport }} · {{ formatRelative(application.CreatedAt) }}
                </p>
              </div>

              <div class="flex-1 min-w-0 space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  <!-- Numa troca, os canais atuais vêm antes com uma seta: aprovar sem ver de onde
                       para onde é decidir às cegas. -->
                  <template v-if="application.Kind === 1 && application.Current?.length">
                    <span
                      v-for="entry in application.Current"
                      :key="`atual-${entry.Id}`"
                      class="flex items-center gap-1.5 py-1 px-2.5 rounded text-xs ring-1 ring-white/10 bg-white/5 text-white/40"
                    >
                      <PlatformIcon :platform="entry.Platform" class="size-3.5 min-w-3.5" />
                      <span class="line-through">{{ entry.Identifier }}</span>
                    </span>
                    <span class="text-white/30 text-xs">→</span>
                  </template>

                  <span
                    v-for="entry in application.Channels"
                    :key="`${entry.Platform}-${entry.Identifier}`"
                    :class="[
                      'flex items-center gap-1.5 py-1 px-2.5 rounded text-xs font-semibold ring-1',
                      platformColor(entry.Platform),
                    ]"
                  >
                    <PlatformIcon :platform="entry.Platform" class="size-3.5 min-w-3.5" />
                    <span>{{ entry.Identifier }}</span>
                  </span>
                </div>

                <!-- Truncada em uma linha, com o texto completo no tooltip: deixá-la crescer era o
                     que fazia um pedido com mensagem ficar do dobro da altura de um sem. -->
                <p
                  v-if="application.Message"
                  v-tooltip="application.Message"
                  class="text-xs text-white/40 italic truncate"
                >
                  "{{ application.Message }}"
                </p>
                <p v-else class="text-xs text-white/20 italic">Sem mensagem</p>
              </div>

              <!-- Ícone em vez de texto: nenhum dos dois é irreversível de imediato — os dois abrem
                   um dialog de confirmação, que aí sim traz o rótulo por extenso. -->
              <div class="flex items-center gap-1.5 shrink-0">
                <ActionButton
                  type="edit"
                  :icon="Check"
                  :tooltip="application.Kind === 1 ? 'Aprovar troca de canal' : 'Aprovar candidatura'"
                  @click="openReview(application, true)"
                />
                <ActionButton
                  type="destroy"
                  :icon="Close"
                  :tooltip="application.Kind === 1 ? 'Reprovar troca de canal' : 'Reprovar candidatura'"
                  @click="openReview(application, false)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <FreshnessBar :updated-at="listUpdatedAt" />
    </div>

    <!-- AO VIVO -->
    <div
      v-else-if="panel.screen === 'live'"
      key="live"
      class="stagger flex-1 flex flex-col gap-3 overflow-hidden"
    >
      <div class="grid grid-cols-5 gap-2 shrink-0">
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Ao vivo</p>
          <p class="text-xl font-semibold mt-0.5">{{ liveSummary.online }}</p>
          <p class="text-xs text-white/40">de {{ liveSummary.enabled }} canais ativos</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Audiência total</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(liveSummary.viewers) }}</p>
          <p class="text-xs text-white/40">espectadores agora</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Streamers</p>
          <p class="text-xl font-semibold mt-0.5">{{ liveSummary.streamers }}</p>
          <p class="text-xs text-white/40">transmitindo agora</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Maior pico</p>
          <p class="text-xl font-semibold mt-0.5">{{ formatNumber(liveSummary.peak) }}</p>
          <p class="text-xs text-white/40">nas transmissões em curso</p>
        </div>
        <div class="py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
          <p class="text-[0.65rem] text-white/40 font-bold uppercase tracking-widest">Canais</p>
          <p class="text-xl font-semibold mt-0.5">{{ liveSummary.channels }}</p>
          <p class="text-xs text-white/40">
            <span v-if="liveSummary.simulated > 0" class="text-amber-400">
              {{ liveSummary.simulated }} em simulação
            </span>
            <span v-else>{{ liveSummary.channels - liveSummary.enabled }} pausados</span>
          </p>
        </div>
      </div>

      <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-4">
        <Empty v-if="live.length === 0" text="Nenhum canal cadastrado ainda." />

        <!-- NO AR AGORA -->
        <div v-if="onlineChannels.length > 0" class="space-y-2">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40">
            No ar agora <span class="text-emerald-400">· {{ onlineChannels.length }}</span>
          </p>

          <div class="grid grid-cols-2 auto-rows-min gap-2">
            <div
              v-for="channel in onlineChannels"
              :key="channel.Id"
              class="rounded-md ring-1 ring-emerald-400/15 bg-emerald-400/[0.04] overflow-hidden"
            >
              <div class="flex items-center gap-3 py-3 px-4">
                <span
                  v-tooltip="channel.Platform"
                  :class="[
                    'size-9 min-w-9 rounded flex items-center justify-center ring-1',
                    platformColor(channel.Platform),
                  ]"
                >
                  <PlatformIcon :platform="channel.Platform" class="size-4" />
                </span>

                <div class="min-w-0 flex-1">
                  <p class="text-sm font-semibold flex items-center gap-2">
                    <span
                      v-tooltip="'Transmitindo agora'"
                      class="size-2 min-w-2 rounded-full bg-emerald-400 animate-pulse"
                    />
                    <span class="truncate">{{ channel.Identifier }}</span>
                    <Flask
                      v-if="channel.Simulated"
                      v-tooltip="'Transmissão simulada pelo painel — a API não é consultada'"
                      class="size-3.5 min-w-3.5 text-amber-400"
                    />
                  </p>
                  <p class="text-xs text-white/40 truncate">
                    {{ channel.Name }} · #{{ channel.Passport }}
                  </p>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <ActionButton
                    type="tertiary"
                    :icon="Eye"
                    :disabled="!channel.Url"
                    tooltip="Abrir a transmissão"
                    @click="watchChannel(channel)"
                  />
                  <ActionButton type="edit" :icon="Edit" tooltip="Alterar canal" @click="openEdit(channel)" />
                  <ActionButton type="show" :icon="Close" tooltip="Pausar coleta" @click="toggleChannel(channel)" />
                  <ActionButton
                    type="secondary"
                    :icon="Play"
                    tooltip="Simular transmissão"
                    @click="openSimulate(channel)"
                  />
                  <ActionButton type="destroy" tooltip="Remover canal" @click="removing = channel" />
                </div>
              </div>

              <!-- Título e métricas numa faixa própria: espremidos na linha do nome, disputavam
                   espaço com os cinco botões e nada respirava. -->
              <div class="py-2.5 px-4 border-t border-white/5 space-y-1.5">
                <p class="text-xs text-white/50 truncate">
                  {{ channel.Title || "Transmissão sem título" }}
                  <span v-if="channel.Game" class="text-white/30">· {{ channel.Game }}</span>
                </p>
                <div class="flex items-center gap-4 text-xs text-white/60">
                  <span v-tooltip="'Espectadores agora'" class="flex items-center gap-1.5 font-semibold">
                    <Viewers class="size-3.5" />{{ formatNumber(channel.Viewers) }}
                  </span>
                  <span v-tooltip="'Tempo de transmissão'" class="flex items-center gap-1.5">
                    <Duration class="size-3.5" />{{ formatDuration(Math.max(now - channel.StartedAt, 0)) }}
                  </span>
                  <span v-tooltip="'Pico desta transmissão'" class="flex items-center gap-1.5">
                    <Peak class="size-3.5" />{{ formatNumber(channel.PeakViewers) }}
                  </span>
                  <span v-tooltip="'Média desta transmissão'" class="flex items-center gap-1.5">
                    <Average class="size-3.5" />{{ formatNumber(channel.AvgViewers) }}
                  </span>
                  <span
                    v-tooltip="'Pontos acumulados nesta transmissão'"
                    :class="[
                      'flex items-center gap-1.5 font-semibold ml-auto',
                      theme.grayscale ? 'text-white' : 'text-main',
                    ]"
                  >
                    <Points class="size-3.5" />{{ formatNumber(channel.SessionScore) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- FORA DO AR -->
        <!-- Linha de largura total, não card: sem métricas nem título, um card de meia largura
             ficava com metade vazia e deixava a grade irregular. -->
        <div v-if="offlineChannels.length > 0" class="space-y-2">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40">
            Fora do ar · {{ offlineChannels.length }}
          </p>

          <div class="space-y-1.5">
            <div
              v-for="channel in offlineChannels"
              :key="channel.Id"
              class="flex items-center gap-3 py-2.5 px-4 rounded-md ring-1 ring-white/5 bg-white/5"
            >
              <span
                v-tooltip="channel.Platform"
                :class="[
                  'size-7 min-w-7 rounded flex items-center justify-center ring-1',
                  platformColor(channel.Platform),
                ]"
              >
                <PlatformIcon :platform="channel.Platform" class="size-3.5" />
              </span>

              <div class="min-w-0 flex-1">
                <p class="text-sm font-semibold flex items-center gap-2">
                  <span v-tooltip="'Fora do ar'" class="size-2 min-w-2 rounded-full bg-red-500" />
                  <span class="truncate">{{ channel.Identifier }}</span>
                  <Flask
                    v-if="channel.Simulated"
                    v-tooltip="'Simulação ligada, mas sem transmissão em curso'"
                    class="size-3.5 min-w-3.5 text-amber-400"
                  />
                  <Pause
                    v-else-if="!channel.Enabled"
                    v-tooltip="'Coleta pausada'"
                    class="size-3.5 min-w-3.5 text-white/40"
                  />
                  <!-- Sem o streamer na cidade a coleta nem acontece; sem esse sinal, "fora do ar"
                       seria ambíguo entre "parou de transmitir" e "ninguém está consultando". -->
                  <Away
                    v-else-if="!channel.Connected"
                    v-tooltip="'Streamer fora da cidade — a coleta está suspensa'"
                    class="size-3.5 min-w-3.5 text-white/30"
                  />
                </p>
              </div>

              <p class="text-xs text-white/40 truncate shrink-0 w-56 text-right">
                {{ channel.Name }} · #{{ channel.Passport }}
              </p>

              <div class="flex items-center gap-1.5 shrink-0">
                <ActionButton
                  type="tertiary"
                  :icon="Eye"
                  :disabled="!channel.Url"
                  tooltip="Abrir o canal"
                  @click="watchChannel(channel)"
                />
                <ActionButton type="edit" :icon="Edit" tooltip="Alterar canal" @click="openEdit(channel)" />
                <ActionButton
                  :type="channel.Enabled ? 'show' : 'primary'"
                  :icon="channel.Enabled ? Close : Check"
                  :tooltip="channel.Enabled ? 'Pausar coleta' : 'Retomar coleta'"
                  @click="toggleChannel(channel)"
                />
                <ActionButton
                  type="secondary"
                  :icon="Play"
                  tooltip="Simular transmissão"
                  @click="openSimulate(channel)"
                />
                <ActionButton type="destroy" tooltip="Remover canal" @click="removing = channel" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <FreshnessBar :updated-at="liveUpdatedAt" :polls="polls" />
    </div>

    <!-- STREAMERS -->
    <div
      v-else-if="panel.screen === 'streamers'"
      key="streamers"
      class="stagger flex-1 flex flex-col gap-3 overflow-hidden"
    >
      <div class="flex items-center gap-3 shrink-0">
        <SearchInput v-model="search" placeholder="Buscar por nome ou passaporte..." class="flex-1" />
        <button
          type="button"
          v-tooltip="'Cadastrar um streamer sem passar pela fila de candidaturas'"
          :class="[
            'shrink-0 flex items-center gap-2 py-2.5 px-4 rounded-md text-sm font-bold transition-colors',
            theme.grayscale
              ? 'bg-white text-from hover:bg-neutral-300'
              : 'bg-main text-mainText hover:bg-mainHover',
          ]"
          @click="openAdd"
        >
          <Plus class="size-4 min-w-4" />
          <span>Novo streamer</span>
        </button>
      </div>

      <Empty v-if="filteredStreamers.length === 0" text="Nenhum streamer encontrado." />
      <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-2">
        <div
          v-for="streamer in filteredStreamers"
          :key="streamer.Passport"
          class="rounded-md ring-1 ring-white/5 bg-white/5 overflow-hidden"
        >
          <button
            type="button"
            class="w-full flex items-center gap-3 py-3 px-5 text-left hover:bg-white/5 transition-colors"
            @click="openStreamer(streamer)"
          >
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold flex items-center gap-2">
                <!-- Sempre presente, verde ou vermelho: com o ponto aparecendo só para quem está
                     no ar, o nome de quem está offline começava numa coluna diferente e a lista
                     ficava desalinhada. -->
                <span
                  v-tooltip="streamer.Online > 0 ? 'Transmitindo agora' : 'Fora do ar'"
                  :class="[
                    'size-2 min-w-2 rounded-full',
                    streamer.Online > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-red-500',
                  ]"
                />
                <span class="truncate">{{ streamer.Name }}</span>
                <span v-if="streamer.Online > 0" class="text-emerald-400 text-xs font-bold shrink-0">
                  · {{ formatNumber(streamer.Viewers) }} ao vivo
                </span>
              </p>
              <p class="text-xs text-white/40 flex items-center gap-3">
                <span>#{{ streamer.Passport }}</span>
                <span v-tooltip="'Nível atual'">{{ streamer.TierName || "-" }}</span>
                <span v-tooltip="'Transmissões na janela'" class="flex items-center gap-1">
                  <Broadcast class="size-3" />{{ streamer.Sessions }}
                </span>
                <span v-tooltip="'Tempo no ar na janela'" class="flex items-center gap-1">
                  <Duration class="size-3" />{{ formatDuration(streamer.Seconds) }}
                </span>
                <span v-tooltip="'Maior pico na janela'" class="flex items-center gap-1">
                  <Peak class="size-3" />{{ formatNumber(streamer.Peak) }}
                </span>
                <span v-if="streamer.LastAt" v-tooltip="'Última transmissão'">
                  {{ formatRelative(streamer.LastAt) }}
                </span>
                <span v-else>sem transmissões na janela</span>
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <span
                v-for="channel in streamer.Channels"
                :key="channel.Id"
                :class="[
                  'flex items-center gap-1.5 py-0.5 px-2 rounded text-xs ring-1',
                  platformColor(channel.Platform),
                ]"
              >
                <PlatformIcon :platform="channel.Platform" class="size-3.5 min-w-3.5" />
                <span>{{ channel.Identifier }}</span>
              </span>
            </div>
            <span
              v-tooltip="`Pontuação nos últimos ${panel.tierWindowDays} dias`"
              :class="[
                'flex items-center gap-1.5 text-sm font-bold shrink-0 w-24 justify-end',
                theme.grayscale ? 'text-white' : 'text-main',
              ]"
            >
              <Points class="size-4" />{{ formatNumber(streamer.Score) }}
            </span>

            <!-- `.stop` porque a linha inteira é um botão que expande o histórico. -->
            <ActionButton
              type="edit"
              :icon="Points"
              tooltip="Ajustar pontuação"
              @click.stop="openAdjust(streamer)"
            />
          </button>

          <div
            v-if="selectedStreamer?.Passport === streamer.Passport"
            class="px-5 pb-4 space-y-2 border-t border-white/5 pt-3"
          >
            <div v-if="adjustments.length > 0" class="space-y-1.5 pb-2">
              <p class="text-xs uppercase tracking-widest font-bold text-white/30 px-1">
                Ajustes manuais
              </p>
              <div
                v-for="entry in adjustments"
                :key="entry.Id"
                class="flex items-center gap-3 py-1.5 px-3 rounded text-xs bg-white/5"
              >
                <span
                  :class="[
                    'font-bold shrink-0 w-14',
                    entry.Score > 0 ? 'text-emerald-400' : 'text-red-400',
                  ]"
                >
                  {{ entry.Score > 0 ? "+" : "" }}{{ formatNumber(entry.Score) }}
                </span>
                <span class="flex-1 min-w-0 truncate text-white/50">{{ entry.Reason }}</span>
                <span class="text-white/30 shrink-0">
                  {{ entry.CreatedByName }} · {{ formatRelative(entry.CreatedAt) }}
                </span>
              </div>
            </div>

            <Empty v-if="sessions.length === 0" text="Nenhuma transmissão registrada." />
            <div v-else class="space-y-1.5">
              <div v-for="session in sessions" :key="session.Id">
                <button
                  type="button"
                  class="w-full flex items-center gap-3 py-2 px-3 rounded text-left text-xs hover:bg-white/5 transition-colors"
                  @click="openSession(session)"
                >
                  <span
                    v-tooltip="session.Platform"
                    :class="[
                      'size-5 min-w-5 rounded flex items-center justify-center ring-1',
                      platformColor(session.Platform),
                    ]"
                  >
                    <PlatformIcon :platform="session.Platform" class="size-3" />
                  </span>
                  <span class="text-white/40">{{ formatDateTime(session.StartedAt) }}</span>
                  <span class="flex-1 truncate text-white/60">{{ session.Title || "-" }}</span>
                  <span v-if="session.Game" v-tooltip="'Categoria na plataforma'" class="text-white/30 truncate max-w-32">
                    {{ session.Game }}
                  </span>
                  <span
                    v-if="!session.EndedAt"
                    v-tooltip="'Espectadores agora'"
                    class="flex items-center gap-1 font-bold text-emerald-400"
                  >
                    <span class="size-1.5 min-w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {{ formatNumber(session.Viewers) }}
                  </span>
                  <span v-tooltip="'Duração'" class="flex items-center gap-1 text-white/50">
                    <Duration class="size-3" />{{
                      formatDuration(
                        session.EndedAt ? session.DurationSeconds : Math.max(now - session.StartedAt, 0),
                      )
                    }}
                  </span>
                  <span v-tooltip="'Pico de espectadores'" class="flex items-center gap-1 text-white/50">
                    <Peak class="size-3" />{{ formatNumber(session.PeakViewers) }}
                  </span>
                  <span v-tooltip="'Média de espectadores'" class="flex items-center gap-1 text-white/50">
                    <Average class="size-3" />{{ formatNumber(session.AvgViewers) }}
                  </span>
                  <span
                    v-tooltip="
                      scoreBlocker(
                        session,
                        session.EndedAt ? session.DurationSeconds : Math.max(now - session.StartedAt, 0),
                      ) || 'Pontuação'
                    "
                    :class="[
                      'flex items-center gap-1 font-bold',
                      session.Counted ? (theme.grayscale ? 'text-white' : 'text-main') : 'text-white/25',
                    ]"
                  >
                    <Points class="size-3" />{{ formatNumber(session.Score) }}
                  </span>
                </button>

                <div v-if="selectedSession?.Id === session.Id" class="pt-2 pb-1 px-3">
                  <ViewersChart :samples="samples" :live="liveOf(session)" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <FreshnessBar :updated-at="listUpdatedAt" />
    </div>

    <!-- LOJA -->
    <div v-else-if="panel.screen === 'shop'" key="shop" class="flex-1 overflow-hidden">
      <ShopAdmin />
    </div>

    <!-- MEU CANAL -->
    <div v-else key="mine" class="flex-1 overflow-hidden">
      <StreamerView embedded />
    </div>
    </Transition>

    <!-- DIALOGS -->
    <Dialog
      :show="!!reviewing"
      :title="`${reviewApprove ? 'Aprovar' : 'Reprovar'} ${reviewing?.Kind === 1 ? 'troca de canal' : 'candidatura'}`"
      :icon="reviewApprove ? Check : Warning"
      :confirm-text="reviewApprove ? 'Aprovar' : 'Reprovar'"
      :loading="savingReview"
      :confirm-disabled="!reviewApprove && !reviewNote.trim()"
      @close="reviewing = null"
      @confirm="confirmReview"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          <template v-if="reviewApprove && reviewing?.Kind === 1">
            Aplicar a troca de <b>{{ reviewing?.Name }}</b
            >? Os canais passam a ser exatamente os pedidos — plataformas fora do pedido deixam de
            ser monitoradas. O histórico de transmissões é preservado.
          </template>
          <template v-else-if="reviewApprove">
            Aprovar <b>{{ reviewing?.Name }}</b
            >? Os canais serão cadastrados e o monitoramento começa em seguida.
          </template>
          <template v-else>
            Reprovar <b>{{ reviewing?.Name }}</b
            >? O motivo é obrigatório e será mostrado a ele.
          </template>
        </p>
        <!-- Textarea, não Input: o motivo da reprovação é lido pelo jogador e costuma precisar de
             mais de uma frase — numa linha só, o texto rolava para fora enquanto ele escrevia. -->
        <Textarea
          v-model="reviewNote"
          :label="reviewApprove ? 'Observação (opcional)' : 'Motivo da reprovação'"
          :placeholder="reviewApprove ? '' : 'Explique o que precisa mudar para uma próxima tentativa'"
          :rows="3"
          :max="255"
        />
      </div>
    </Dialog>

    <Dialog
      :show="!!simulating"
      title="Simular transmissão"
      :icon="Play"
      confirm-text="Ligar simulação"
      :loading="savingSimulation"
      @close="simulating = null"
      @confirm="confirmSimulate(true)"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          Injeta um estado "ao vivo" em <b>{{ simulating?.Identifier }}</b> para testar sessão,
          pontuação e promoção sem depender de uma transmissão real. Enquanto ativa, a consulta à
          API ignora este canal.
        </p>
        <Input v-model="simulateViewers" label="Espectadores" number step="1" :number-min="0" />
        <button
          v-if="simulating?.Simulated"
          type="button"
          class="w-full py-2.5 rounded-md text-sm font-bold text-red-500 bg-red-500/10 ring-1 ring-red-500/20 hover:bg-red-500 hover:text-white transition-colors"
          @click="confirmSimulate(false)"
        >
          Encerrar simulação
        </button>
      </div>
    </Dialog>

    <Dialog
      :show="!!adjusting"
      title="Ajustar pontuação"
      :icon="Points"
      confirm-text="Aplicar"
      :loading="savingAdjust"
      :confirm-disabled="!adjustForm.Reason.trim() || Number(adjustForm.Score) === 0"
      @close="adjusting = null"
      @confirm="confirmAdjust"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          Creditar ou descontar pontos de <b>{{ adjusting?.Name }}</b>. Use valor negativo para
          punir. O lançamento entra no ranking <b>e</b> no saldo da loja, e pode mudar o nível.
        </p>

        <Input v-model="adjustForm.Score" label="Pontos" number step="1" />

        <Textarea
          v-model="adjustForm.Reason"
          label="Motivo"
          placeholder="Ex.: transmissão de 3h não detectada pela API"
          :rows="3"
          :max="255"
        />

        <small class="block text-white/40 text-xs px-1">
          O motivo é obrigatório e aparece para o streamer no painel dele — um ajuste sem
          justificativa é indistinguível de erro ou favorecimento.
        </small>
      </div>
    </Dialog>

    <Dialog
      :show="adding"
      title="Novo streamer"
      :icon="Plus"
      confirm-text="Cadastrar"
      :loading="savingAdd"
      :confirm-disabled="!String(addForm.Passport).trim()"
      @close="adding = false"
      @confirm="confirmAdd"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          Cadastra o streamer direto, sem pedido. As mesmas regras da aprovação continuam valendo —
          um canal por plataforma, e nenhum já vinculado a outro streamer.
        </p>

        <Input v-model="addForm.Passport" label="Passaporte" number step="1" :number-min="1" />

        <ChannelFields v-model="addForm.Channels" />

        <small class="block text-white/40 text-xs px-1">
          Ele entra no nível mais baixo e sobe conforme a pontuação. Uma candidatura pendente
          do mesmo jogador é encerrada como aprovada.
        </small>
      </div>
    </Dialog>

    <Dialog
      :show="!!editing"
      title="Alterar canal"
      :icon="Edit"
      confirm-text="Alterar"
      :loading="savingEdit"
      :confirm-disabled="!editIdentifier.trim() || editIdentifier.trim() === editing?.Identifier"
      @close="editing = null"
      @confirm="confirmEdit"
    >
      <div class="space-y-3 text-left">
        <p class="text-sm text-white/60 text-center">
          Trocar o canal de <b>{{ editing?.Name }}</b> na <b>{{ editing?.Platform }}</b> sem passar
          pela fila de pedidos. Uma transmissão em curso é encerrada, porque a partir daqui o canal
          monitorado é outro.
        </p>

        <Input v-model="editIdentifier" :label="editing?.Platform" :max="128" />

        <small class="block text-white/40 text-xs px-1">
          Aceita o nome do canal ou a URL completa. O histórico de transmissões é preservado.
        </small>
      </div>
    </Dialog>

    <Dialog
      :show="!!removing"
      title="Remover canal"
      :icon="Trash"
      confirm-text="Remover"
      :loading="savingRemove"
      @close="removing = null"
      @confirm="confirmRemove"
    >
      <p class="text-sm text-white/60 text-center">
        Remover <b>{{ removing?.Identifier }}</b>? O histórico de transmissões é mantido, mas o canal
        deixa de ser monitorado. Se for o último canal do streamer, ele perde o grupo.
      </p>
    </Dialog>

    <SettingsDialog :show="showSettings" @close="showSettings = false" />
  </div>
</template>
