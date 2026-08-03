<script setup>
import { onMounted, ref } from "vue";
import fetchNui from "@utils/fetchNui";
import PageTitle from "@components/PageTitle.vue";
import Container from "@components/Container.vue";
import Empty from "@components/Empty.vue";
import Loading from "@components/Loading.vue";
import Trophy from "@icons/Trophy.vue";
import Clock from "@icons/Clock.vue";

const numberFormat = new Intl.NumberFormat("pt-BR");
const formatNumber = (value) => numberFormat.format(value);
const loading = ref(true);
const ranking = ref([]);
const podium = {
  1: "bg-yellow-500/15 text-yellow-400",
  2: "bg-gray-400/15 text-gray-300",
  3: "bg-amber-600/15 text-amber-500",
};

function formatMinutes(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours > 0 ? `${formatNumber(hours)}h ${minutes}min` : `${minutes}min`;
}

onMounted(async () => {
  loading.value = true;
  const response = await fetchNui("Ranking");
  ranking.value = Array.isArray(response) ? response : [];
  loading.value = false;
});
</script>

<template>
  <div class="h-full flex flex-col gap-5 overflow-hidden">
    <PageTitle
      :icon="Trophy"
      title="Ranking"
      description="Tempo total de transmissão dos streamers parceiros."
    />
    <Container class="flex-1 flex flex-col overflow-hidden">
      <div
        class="grid grid-cols-[5rem_1fr_10rem_7rem] gap-3 px-5 py-3 text-xs font-bold text-white/40 tracking-wider uppercase border-b border-white/5"
      >
        <span class="text-center">Posição</span>
        <span>Streamer</span>
        <span class="text-center">Tempo de Live</span>
        <span class="text-center">Pontos</span>
      </div>
      <div v-if="loading" class="flex-1 flex items-center justify-center">
        <Loading text="Carregando ranking..." />
      </div>
      <Empty
        v-else-if="ranking.length === 0"
        text="Nenhum streamer no ranking."
        class="flex-1"
      />
      <div
        v-else
        class="flex-1 overflow-y-auto scrollbar-hide divide-y divide-white/5"
      >
        <div
          v-for="(streamer, index) in ranking"
          :key="streamer.Passport"
          class="grid grid-cols-[5rem_1fr_10rem_7rem] items-center gap-3 px-5 py-3"
        >
          <div class="flex justify-center">
            <span
              :class="[
                'w-8 h-8 rounded-md flex items-center justify-center text-sm font-bold',
                podium[index + 1] || 'bg-white/5 text-white/40',
              ]"
            >
              {{ index + 1 }}º
            </span>
          </div>
          <div class="min-w-0">
            <p class="font-semibold truncate">{{ streamer.Name }}</p>
            <p class="text-xs text-white/40">
              Passaporte {{ streamer.Passport }}
            </p>
          </div>
          <div
            class="flex items-center justify-center gap-1.5 text-sm font-semibold"
          >
            <Clock class="size-4 text-white/40" />
            {{ formatMinutes(streamer.Minutes) }}
          </div>
          <p class="font-bold text-accept-background text-center">
            {{ formatNumber(streamer.Points) }}
          </p>
        </div>
      </div>
    </Container>
  </div>
</template>
