<script setup>
/**
 * Ranking dos streamers na janela de avaliação.
 *
 * Aberto a qualquer jogador, inclusive quem ainda não é streamer: o ranking é o
 * que dá sentido à pontuação, e escondê-lo de quem está se candidatando tiraria
 * justamente o efeito de atrair gente para o programa.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import fetchNui from "@utils/fetchNui";
import openUrl from "@utils/openUrl";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { panel } from "@stores/panel";
import { formatNumber, formatDuration, platformColor } from "@utils/format";
import Empty from "@components/Empty.vue";
import FreshnessBar from "@components/FreshnessBar.vue";
import PlatformIcon from "@components/PlatformIcon.vue";
import Points from "@icons/Points.vue";
import Duration from "@icons/Duration.vue";
import Peak from "@icons/Peak.vue";
import Broadcast from "@icons/Broadcast.vue";

const entries = ref([]);
const updatedAt = ref(0);
const windowDays = ref(30);

let timer = null;

async function load() {
  const response = (await fetchNui("Ranking", {})) || {};
  entries.value = Array.isArray(response.Entries) ? response.Entries : [];
  updatedAt.value = response.UpdatedAt || 0;
  windowDays.value = response.TierWindowDays || 30;
}

/** O próprio jogador pode estar fora do corte da consulta (50 primeiros). */
const outside = computed(
  () => entries.value.length > 0 && !entries.value.some((entry) => entry.Self),
);

/**
 * Abre o canal no navegador do sistema. `window.open` não funciona no CEF do
 * FiveM — quem faz isso é a native `openUrl`, e no dev sobra copiar o link.
 */
async function watchChannel(channel) {
  const result = await openUrl(channel.Url);

  if (result === "copied") {
    notify({ type: "amarelo", title: "Link copiado", text: channel.Url });
  } else if (result === "failed") {
    notify({ type: "vermelho", title: "Atenção", text: "Não foi possível abrir o endereço." });
  }
}

/** Ouro, prata e bronze para o pódio; o resto fica neutro. */
function positionClass(position) {
  if (position === 1) return "bg-amber-400/15 text-amber-400 ring-amber-400/25";
  if (position === 2) return "bg-slate-300/15 text-slate-300 ring-slate-300/25";
  if (position === 3) return "bg-orange-400/15 text-orange-400 ring-orange-400/25";
  return "bg-white/5 text-white/40 ring-white/10";
}

onMounted(() => {
  load();
  timer = setInterval(() => {
    if (panel.isOpen) load();
  }, 10000);
});

onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div class="size-full flex flex-col gap-3 overflow-hidden">
    <div class="flex items-baseline justify-between gap-4 shrink-0">
      <p class="text-xs uppercase tracking-widest font-bold text-white/40">
        Pontuação dos últimos {{ windowDays }} dias
      </p>
      <p v-if="outside" class="text-xs text-white/30">
        Você ainda não aparece entre os primeiros colocados.
      </p>
    </div>

    <Empty v-if="entries.length === 0" text="Ninguém pontuou na janela de avaliação ainda." />

    <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-1.5">
      <div
        v-for="entry in entries"
        :key="entry.Passport"
        :class="[
          'flex items-center gap-3 py-2.5 px-4 rounded-md ring-1',
          // A própria linha é destacada — sem isso o jogador teria que caçar o
          // próprio nome numa lista de 50.
          entry.Self
            ? theme.grayscale
              ? 'bg-white/10 ring-white/20'
              : 'bg-main/10 ring-main/25'
            : 'bg-white/5 ring-white/5',
        ]"
      >
        <span
          :class="[
            'size-7 min-w-7 rounded-md flex items-center justify-center text-xs font-bold ring-1',
            positionClass(entry.Position),
          ]"
        >
          {{ entry.Position }}
        </span>

        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold flex items-center gap-2">
            <!-- Sempre presente, verde ou vermelho: com o ponto aparecendo só para quem está no
                 ar, o nome de quem está offline começava numa coluna diferente e a lista ficava
                 desalinhada. -->
            <span
              v-tooltip="
                entry.Online > 0
                  ? `Transmitindo agora · ${formatNumber(entry.Viewers)} espectadores`
                  : 'Fora do ar'
              "
              :class="[
                'size-2 min-w-2 rounded-full',
                entry.Online > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-red-500',
              ]"
            />
            <span class="truncate">{{ entry.Name }}</span>
          </p>
          <p class="text-xs text-white/40">#{{ entry.Passport }} · {{ entry.TierName || "-" }}</p>
        </div>

        <!-- Selos clicáveis: é daqui que um jogador sai para assistir. -->
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            v-for="channel in entry.Channels"
            :key="channel.Platform"
            type="button"
            v-tooltip="
              channel.Online
                ? `Assistir ${channel.Identifier} ao vivo · ${formatNumber(channel.Viewers)} espectadores`
                : `Abrir ${channel.Identifier} na ${channel.Platform}`
            "
            :disabled="!channel.Url"
            :class="[
              'size-6 min-w-6 rounded flex items-center justify-center ring-1 transition hover:brightness-150 disabled:cursor-not-allowed',
              platformColor(channel.Platform),
            ]"
            @click.stop="watchChannel(channel)"
          >
            <PlatformIcon :platform="channel.Platform" class="size-3.5" />
          </button>
        </div>

        <div class="flex items-center gap-4 text-xs text-white/50 shrink-0">
          <span v-tooltip="'Transmissões na janela'" class="flex items-center gap-1.5">
            <Broadcast class="size-3.5" />{{ entry.Sessions }}
          </span>
          <span v-tooltip="'Tempo no ar na janela'" class="flex items-center gap-1.5">
            <Duration class="size-3.5" />{{ formatDuration(entry.Seconds) }}
          </span>
          <span v-tooltip="'Maior pico na janela'" class="flex items-center gap-1.5">
            <Peak class="size-3.5" />{{ formatNumber(entry.Peak) }}
          </span>
        </div>

        <span
          v-tooltip="'Pontuação na janela'"
          :class="[
            'flex items-center gap-1.5 text-sm font-bold shrink-0 w-24 justify-end',
            theme.grayscale ? 'text-white' : 'text-main',
          ]"
        >
          <Points class="size-4" />{{ formatNumber(entry.Score) }}
        </span>
      </div>
    </div>

    <FreshnessBar :updated-at="updatedAt" :polls="panel.polls" />
  </div>
</template>
