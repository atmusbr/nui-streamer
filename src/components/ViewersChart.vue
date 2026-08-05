<script setup>
/**
 * Gráfico de audiência de uma sessão, em SVG puro — sem biblioteca de charts,
 * que para uma série simples só engordaria o bundle.
 *
 * As amostras vêm de `streamer_samples` (uma por consulta enquanto a live está
 * no ar), então o eixo X é o tempo real decorrido, não o índice da amostra:
 * uma consulta perdida vira um trecho mais largo, não um ponto deslocado.
 *
 * Quando a transmissão está em curso, `live` traz o estado que o servidor tem
 * em memória. Ele entra como ponto final: a última amostra gravada pode estar
 * um intervalo de coleta atrás, e sem isso a curva ficaria congelada num
 * passado que o resto do painel já não mostra.
 *
 * O viewBox acompanha a largura REAL medida do elemento, em vez de usar um
 * valor fixo com `preserveAspectRatio="none"`. Escalar o desenho deformaria
 * qualquer forma que tenha as duas dimensões (o marcador do ponto ao vivo
 * viraria uma elipse) e bagunçaria a conversão da posição do mouse para
 * coordenada do gráfico, que é o que o tooltip precisa.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { theme } from "@stores/theme";
import { formatNumber, formatDateTime, formatTime } from "@utils/format";
import Low from "@icons/Low.vue";
import Samples from "@icons/Samples.vue";

const props = defineProps({
  samples: { type: Array, default: () => [] },
  live: { type: Object, default: null },
});

const HEIGHT = 168;
// Margens para os rótulos dos eixos: sem elas o texto sairia por cima da curva.
const PAD = { left: 46, right: 10, top: 12, bottom: 22 };

const container = ref(null);
const width = ref(0);
const hover = ref(null);

let observer = null;

onMounted(() => {
  // A largura depende do painel, que é fixo, mas a lista pode ganhar barra de rolagem — o
  // ResizeObserver cobre isso sem precisar reagir a evento de janela.
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.floor(entry.contentRect.width);
  });
  observer.observe(container.value);
});

onUnmounted(() => observer?.disconnect());

/** Amostras gravadas + o ponto ao vivo, se ele for mais novo que a última. */
const series = computed(() => {
  const list = (props.samples || []).map((sample) => ({
    t: Number(sample.Timestamp) || 0,
    v: Number(sample.Viewers) || 0,
  }));

  const live = props.live;
  if (live?.Online) {
    const at = Number(live.LastSeenAt) || 0;
    const last = list[list.length - 1];

    if (at && (!last || at > last.t)) {
      list.push({ t: at, v: Number(live.Viewers) || 0 });
    }
  }

  return list;
});

/**
 * Teto do eixo Y arredondado para um valor "redondo" (meia-década acima do
 * pico). Usar o pico cru como teto encostaria a curva no topo e daria rótulos
 * como "3.154", que não ajudam a ler a escala.
 */
function niceMax(value) {
  if (value <= 1) return 1;
  const unit = Math.pow(10, Math.floor(Math.log10(value))) / 2;
  return Math.max(Math.ceil(value / unit) * unit, 1);
}

const chart = computed(() => {
  const list = series.value;
  if (list.length < 2 || width.value < 120) return null;

  const first = list[0].t;
  const last = list[list.length - 1].t;
  const span = Math.max(last - first, 1);

  const values = list.map((point) => point.v);
  const peak = Math.max(...values);
  const low = Math.min(...values);
  const average = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

  const max = niceMax(peak);

  const plotWidth = Math.max(width.value - PAD.left - PAD.right, 1);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;

  const scaleX = (t) => PAD.left + ((t - first) / span) * plotWidth;
  const scaleY = (v) => PAD.top + plotHeight - (v / max) * plotHeight;

  const points = list.map((point) => ({
    x: scaleX(point.t),
    y: scaleY(point.v),
    t: point.t,
    v: point.v,
  }));

  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const baseline = PAD.top + plotHeight;

  return {
    points,
    line,
    // Fecha o polígono na base para preencher a área sob a curva.
    area: `${line} ${scaleX(last)},${baseline} ${scaleX(first)},${baseline}`,
    tip: points[points.length - 1],
    peak,
    low,
    average,
    max,
    first,
    last,
    span,
    baseline,
    left: PAD.left,
    right: width.value - PAD.right,
    top: PAD.top,
    // Três linhas de grade bastam nesta altura; mais viraria ruído.
    ticks: [0, max / 2, max].map((value) => ({ value, y: scaleY(value) })),
    // A média dá a referência que a curva sozinha não dá: um pico isolado parece
    // um patamar quando não há com o que comparar.
    averageY: scaleY(average),
  };
});

const stroke = computed(() => (theme.value.grayscale ? "#ffffff" : "rgb(var(--main))"));

/**
 * Ponto mais próximo do cursor no eixo do tempo. Busca linear porque a série é
 * pequena (uma amostra por intervalo de coleta) e roda só no mousemove.
 */
function onMove(event) {
  const current = chart.value;
  if (!current) return;

  // O viewBox tem exatamente a largura medida, então o pixel do mouse já é a
  // coordenada do gráfico — sem essa igualdade seria preciso reescalar aqui.
  const x = event.clientX - event.currentTarget.getBoundingClientRect().left;

  let nearest = current.points[0];
  for (const point of current.points) {
    if (Math.abs(point.x - x) < Math.abs(nearest.x - x)) nearest = point;
  }

  hover.value = nearest;
}

/** Mantém o balão dentro do gráfico quando o ponto está perto das bordas. */
const hoverStyle = computed(() => {
  if (!hover.value || !chart.value) return null;

  const half = 60;
  const x = Math.min(Math.max(hover.value.x, chart.value.left + half), chart.value.right - half);

  return { left: `${x}px`, top: `${Math.max(hover.value.y - 46, 2)}px` };
});
</script>

<template>
  <div ref="container" class="relative">
    <div
      v-if="series.length < 2"
      class="flex items-center justify-center py-3 px-3 rounded-md border border-dashed border-white/10 text-white/30 text-xs text-center"
    >
      <span>Amostras insuficientes para o gráfico desta transmissão.</span>
    </div>

    <!-- Há série, mas a largura ainda não foi medida: reserva a altura final para a lista não
         pular quando o ResizeObserver responder, no quadro seguinte. -->
    <div v-else-if="!chart" :style="{ height: `${HEIGHT + 22}px` }" />

    <template v-else>
      <!-- Só o que a linha da transmissão NÃO diz. Pico, média e duração ficam lá; repetir aqui
           era a mesma informação duas vezes com um centímetro de distância. -->
      <div class="flex items-center gap-4 text-xs mb-1 text-white/40">
        <span v-tooltip="'Menor audiência registrada'" class="flex items-center gap-1">
          <Low class="size-3.5 min-w-3.5" /><b class="text-white/70">{{ formatNumber(chart.low) }}</b>
        </span>
        <span v-tooltip="'Amostras coletadas'" class="flex items-center gap-1">
          <Samples class="size-3.5 min-w-3.5" /><b class="text-white/70">{{ chart.points.length }}</b>
        </span>

        <!-- Legenda: sem ela, a linha tracejada não se explica. -->
        <span class="flex-1 flex items-center justify-end gap-3">
          <span class="flex items-center gap-1.5">
            <span class="w-3 h-0.5 rounded-full" :style="{ backgroundColor: stroke }" />
            Audiência
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-3 border-t border-dashed border-white/40" />
            Média ({{ formatNumber(chart.average) }})
          </span>
        </span>
      </div>

      <svg
        :viewBox="`0 0 ${width} ${HEIGHT}`"
        :height="HEIGHT"
        class="w-full rounded-md ring-1 ring-white/5 bg-white/5"
        @mousemove="onMove"
        @mouseleave="hover = null"
      >
        <!-- Grade e escala do eixo Y -->
        <g>
          <template v-for="tick in chart.ticks" :key="tick.value">
            <line
              :x1="chart.left"
              :x2="chart.right"
              :y1="tick.y"
              :y2="tick.y"
              stroke="#ffffff"
              stroke-width="1"
              opacity="0.06"
            />
            <text
              :x="chart.left - 8"
              :y="tick.y"
              text-anchor="end"
              dominant-baseline="middle"
              fill="#ffffff"
              fill-opacity="0.3"
              font-size="10"
            >
              {{ formatNumber(tick.value) }}
            </text>
          </template>
        </g>

        <polygon :points="chart.area" :fill="stroke" opacity="0.12" />

        <line
          :x1="chart.left"
          :x2="chart.right"
          :y1="chart.averageY"
          :y2="chart.averageY"
          stroke="#ffffff"
          stroke-width="1"
          stroke-dasharray="4 4"
          opacity="0.35"
        />

        <polyline
          :points="chart.line"
          fill="none"
          :stroke="stroke"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <!-- Marcador do ponto ao vivo -->
        <circle v-if="live?.Online" :cx="chart.tip.x" :cy="chart.tip.y" r="3.5" :fill="stroke" />

        <!-- Eixo X: início, meio e fim. Só a hora — a data já está no cabeçalho da transmissão,
             logo acima, e repeti-la três vezes aqui não acrescenta nada. -->
        <text
          v-for="mark in [
            { at: chart.first, x: chart.left, anchor: 'start' },
            { at: chart.first + chart.span / 2, x: (chart.left + chart.right) / 2, anchor: 'middle' },
            { at: chart.last, x: chart.right, anchor: 'end' },
          ]"
          :key="mark.anchor"
          :x="mark.x"
          :y="HEIGHT - 6"
          :text-anchor="mark.anchor"
          fill="#ffffff"
          fill-opacity="0.3"
          font-size="10"
        >
          {{ formatTime(mark.at) }}
        </text>

        <!-- Cursor de leitura -->
        <g v-if="hover">
          <line
            :x1="hover.x"
            :x2="hover.x"
            :y1="chart.top"
            :y2="chart.baseline"
            stroke="#ffffff"
            stroke-width="1"
            opacity="0.25"
          />
          <circle :cx="hover.x" :cy="hover.y" r="4" :fill="stroke" stroke="#0b0b0f" stroke-width="2" />
        </g>
      </svg>

      <!-- Balão em HTML, não em SVG: <text> não quebra linha nem aceita as classes do tema. -->
      <div
        v-if="hover"
        class="absolute -translate-x-1/2 pointer-events-none py-1 px-2.5 rounded-md bg-from/95 ring-1 ring-white/10 text-xs whitespace-nowrap z-10"
        :style="hoverStyle"
      >
        <span class="font-bold">{{ formatNumber(hover.v) }}</span>
        <span class="text-white/40"> espectadores</span>
        <span class="text-white/25"> · {{ formatDateTime(hover.t) }}</span>
      </div>
    </template>
  </div>
</template>
