<script setup>
/**
 * Configurações globais do programa. Reúne o que antes eram constantes no
 * código: intervalo de consulta por plataforma, pesos da pontuação, mínimos que
 * uma transmissão precisa atingir, multiplicador por horário, anúncio de live,
 * retenção das amostras e as faixas de promoção.
 *
 * As abas existem porque o formulário passou de 17 para 22 campos mais uma lista
 * de tamanho variável. Numa rolagem única, mexer nos limiares de nível exigia
 * passar por tudo — e campos que nada têm a ver ficavam colados.
 */
import { computed, reactive, ref, watch } from "vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { panel } from "@stores/panel";
import Dialog from "@components/Dialog.vue";
import Input from "@components/Input.vue";
import Checkbox from "@components/Checkbox.vue";
import ActionButton from "@components/ActionButton.vue";
import SettingsIcon from "@icons/Settings.vue";
import Duration from "@icons/Duration.vue";
import Points from "@icons/Points.vue";
import Broadcast from "@icons/Broadcast.vue";
import Trophy from "@icons/Trophy.vue";
import Plus from "@icons/Plus.vue";

const props = defineProps({
  show: { type: Boolean },
});
const emit = defineEmits(["close"]);

const TABS = [
  { key: "collect", label: "Coleta", icon: Duration },
  { key: "score", label: "Pontuação", icon: Points },
  { key: "announce", label: "Anúncios", icon: Broadcast },
  { key: "tiers", label: "Níveis", icon: Trophy },
];

const tab = ref("collect");

const form = reactive({
  PollSeconds: {},
  PointsPerMinute: 1,
  ViewerWeight: 0.05,
  MaxScorePerSession: 2000,
  MinViewers: 0,
  MinDurationMinutes: 10,
  RequiredKeyword: "",
  RequiredGame: "",
  SampleRetentionDays: 30,
  TierWindowDays: 30,
  AutoPromote: true,
  TierThresholds: [],
  HourMultipliers: [],
  AnnounceLive: true,
  AnnounceCooldownMinutes: 60,
  AnnounceMinViewers: 0,
});
const saving = ref(false);

watch(
  () => props.show,
  (value) => {
    if (!value || !panel.settings) return;
    tab.value = "collect";
    Object.assign(form, panel.settings, {
      PollSeconds: { ...(panel.settings.PollSeconds || {}) },
      TierThresholds: (panel.settings.TierThresholds || []).map((entry) => ({ ...entry })),
      HourMultipliers: (panel.settings.HourMultipliers || []).map((entry) => ({ ...entry })),
    });
  },
);

// Índice 1 é o topo da hierarquia; exibir do topo para a base deixa a escada legível.
const sortedTiers = computed(() => [...form.TierThresholds].sort((a, b) => a.Tier - b.Tier));

// Prévia com os valores do formulário, para o admin enxergar o efeito antes de salvar.
const preview = computed(() => {
  const minutes = 180;
  const viewers = 50;
  const raw = minutes * (Number(form.PointsPerMinute) + viewers * Number(form.ViewerWeight));
  return Math.min(Math.round(raw), Number(form.MaxScorePerSession) || Infinity);
});

function addRange() {
  form.HourMultipliers.push({ Name: "", From: 0, To: 6, Multiplier: 2 });
}

function removeRange(index) {
  form.HourMultipliers.splice(index, 1);
}

async function save() {
  saving.value = true;
  try {
    const response = await fetchNui("SaveSettings", JSON.parse(JSON.stringify(form)));
    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível salvar." });
      return;
    }
    panel.settings = response.Settings || panel.settings;
    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    emit("close");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Dialog
    :show="show"
    title="Configurações"
    :icon="SettingsIcon"
    confirm-text="Salvar"
    :loading="saving"
    width="w-[40rem]"
    @close="emit('close')"
    @confirm="save"
  >
    <div class="space-y-4 text-left">
      <nav class="flex items-center gap-2">
        <button
          v-for="entry in TABS"
          :key="entry.key"
          type="button"
          :class="[
            'flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-bold transition-colors',
            tab === entry.key
              ? theme.grayscale
                ? 'bg-white text-from'
                : 'bg-main text-mainText'
              : 'text-white/50 bg-white/5 hover:bg-white/10 hover:text-white',
          ]"
          @click="tab = entry.key"
        >
          <component :is="entry.icon" class="size-4 min-w-4" />
          <span>{{ entry.label }}</span>
        </button>
      </nav>

      <!-- Altura fixa nas quatro abas: sem ela o diálogo mudaria de tamanho a cada troca, e o
           botão de salvar pularia de lugar debaixo do cursor. -->
      <div class="h-[19rem] overflow-hidden overflow-y-auto scrollbar-hide pr-1">
        <div v-if="tab === 'collect'" class="space-y-4">
          <div class="space-y-2">
            <p class="text-xs uppercase tracking-widest font-bold text-white/40">
              Intervalo de consulta (s)
            </p>
            <div class="grid grid-cols-2 gap-3">
              <Input
                v-for="platform in panel.platforms"
                :key="platform"
                v-model="form.PollSeconds[platform]"
                :label="platform"
                number
                step="1"
                :number-min="30"
              />
            </div>
            <small class="block text-white/40 text-xs px-1">
              Mínimo de 30s. Twitch e Kick consultam todos os canais numa requisição só; YouTube e
              TikTok gastam uma por canal, então lá o intervalo maior importa.
            </small>
          </div>

          <div class="space-y-2">
            <p class="text-xs uppercase tracking-widest font-bold text-white/40">Retenção</p>
            <Input
              v-model="form.SampleRetentionDays"
              label="Retenção das amostras (dias)"
              number
              step="1"
              :number-min="1"
            />
            <small class="block text-white/40 text-xs px-1">
              Depois desse prazo o gráfico detalhado some, mas pico e média continuam no histórico
              da transmissão.
            </small>
          </div>
        </div>

        <div v-else-if="tab === 'score'" class="space-y-4">
          <div class="space-y-2">
            <p class="text-xs uppercase tracking-widest font-bold text-white/40">Pesos</p>
            <div class="grid grid-cols-3 gap-3">
              <Input v-model="form.PointsPerMinute" label="Por minuto" number step="0.1" :number-min="0" />
              <Input v-model="form.ViewerWeight" label="Peso da audiência" number step="0.01" :number-min="0" />
              <Input v-model="form.MaxScorePerSession" label="Teto por transmissão" number step="1" :number-min="1" />
            </div>
            <small class="block text-white/40 text-xs px-1">
              Uma live de 3h com média de 50 espectadores renderia
              <b :class="theme.grayscale ? 'text-white' : 'text-main'">{{ preview }}</b> pontos.
            </small>
          </div>

          <div class="space-y-2">
            <p class="text-xs uppercase tracking-widest font-bold text-white/40">
              Requisitos para a transmissão pontuar
            </p>
            <div class="grid grid-cols-2 gap-3">
              <Input v-model="form.MinDurationMinutes" label="Duração mínima (min)" number step="1" :number-min="1" />
              <Input v-model="form.MinViewers" label="Audiência média mínima" number step="1" :number-min="0" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <Input v-model="form.RequiredKeyword" label="Palavra no título" :max="64" />
              <Input v-model="form.RequiredGame" label="Jogo na categoria" :max="64" />
            </div>
            <small class="block text-white/40 text-xs px-1">
              Deixe vazio para não exigir. O jogo só é verificado onde a plataforma informa a
              categoria — <b>Twitch e Kick</b>; no YouTube e no TikTok vale apenas a palavra.
            </small>
          </div>

          <!-- Faixas: lista de tamanho variável, com o mesmo padrão de adicionar/remover da loja. -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-4">
              <p class="text-xs uppercase tracking-widest font-bold text-white/40">
                Multiplicador por horário
              </p>
              <button
                type="button"
                :class="[
                  'flex items-center gap-1.5 py-1 px-2.5 rounded text-xs font-bold transition-colors',
                  theme.grayscale
                    ? 'bg-white/10 text-white hover:bg-white hover:text-from'
                    : 'bg-main/10 text-main hover:bg-main hover:text-mainText',
                ]"
                @click="addRange"
              >
                <Plus class="size-3.5 min-w-3.5" />
                <span>Nova faixa</span>
              </button>
            </div>

            <div
              v-for="(range, index) in form.HourMultipliers"
              :key="index"
              class="flex items-end gap-2"
            >
              <Input v-model="range.Name" label="Nome" placeholder="Madrugada" :max="32" class="flex-1" />
              <Input v-model="range.From" label="De (h)" number step="1" :number-min="0" :number-max="23" compact />
              <Input v-model="range.To" label="Até (h)" number step="1" :number-min="0" :number-max="23" compact />
              <Input v-model="range.Multiplier" label="Fator" number step="0.1" :number-min="0.1" compact />
              <ActionButton type="destroy" tooltip="Remover faixa" @click="removeRange(index)" />
            </div>

            <small class="block text-white/40 text-xs px-1">
              A hora final é exclusiva: <b>0 → 6</b> cobre até 5h59. Terminar antes de começar
              atravessa a meia-noite (<b>22 → 4</b>). Faixas sobrepostas não somam — vence a maior.
            </small>
          </div>
        </div>

        <div v-else-if="tab === 'announce'" class="space-y-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-4">
              <p class="text-xs uppercase tracking-widest font-bold text-white/40">
                Anúncio de transmissão
              </p>
              <Checkbox v-model="form.AnnounceLive" label="Ativo" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <Input
                v-model="form.AnnounceCooldownMinutes"
                label="Carência (min)"
                number
                step="1"
                :number-min="0"
              />
              <Input
                v-model="form.AnnounceMinViewers"
                label="Audiência mínima"
                number
                step="1"
                :number-min="0"
              />
            </div>
            <small class="block text-white/40 text-xs px-1">
              Avisa no chat e no Discord quando um streamer entra ao vivo. A carência é
              <b>por streamer</b>, não por canal: quem abre Twitch e Kick ao mesmo tempo gera um
              anúncio só. Reiniciar o resource zera a contagem.
            </small>
          </div>
        </div>

        <div v-else class="space-y-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-4">
              <p class="text-xs uppercase tracking-widest font-bold text-white/40">
                Promoção de nível
              </p>
              <Checkbox v-model="form.AutoPromote" label="Automática" />
            </div>
            <Input
              v-model="form.TierWindowDays"
              label="Janela de avaliação (dias)"
              number
              step="1"
              :number-min="1"
            />
            <small class="block text-white/40 text-xs px-1">
              A pontuação é somada dentro da janela — fora dela, deixa de contar, então o nível
              reflete atividade recente em vez de acumulado eterno.
            </small>

            <div class="grid grid-cols-5 gap-2 pt-1">
              <div v-for="entry in sortedTiers" :key="entry.Tier">
                <!-- Nome da Hierarchy do vRP, não o índice: é o mesmo rótulo que o streamer vê no
                     painel e na própria ficha, então configurar e conferir falam a mesma língua. -->
                <p class="text-xs text-white/40 mb-1 px-1 truncate">
                  {{ entry.Name || `Nível ${entry.Tier}` }}
                </p>
                <Input v-model="entry.Score" number step="1" :number-min="0" compact />
              </div>
            </div>
            <small class="block text-white/40 text-xs px-1">
              Pontuação mínima de cada nível, do topo (maior salário e mochila) até a concedida na
              aprovação. Os nomes vêm da configuração do grupo <b>Streamer</b> no vRP.
            </small>
          </div>
        </div>
      </div>
    </div>
  </Dialog>
</template>
