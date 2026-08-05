<script setup>
/**
 * Rodapé de frescor. Uma frase só, respondendo a única pergunta que interessa
 * aqui: quando esses números mudam de novo?
 *
 * A versão anterior mostrava quatro coisas ao mesmo tempo — idade do painel,
 * contagem da recarga, e um "em Xs" por plataforma sem dizer "em Xs até o quê".
 * Era informação demais para um rodapé, e nenhuma delas se explicava sozinha.
 *
 * O que decide a frase:
 *   sem resposta   → o servidor parou de responder (o mais grave, vem primeiro)
 *   falha          → alguma plataforma não respondeu na última consulta
 *   normal         → contagem até a próxima coleta
 *
 * O detalhe por plataforma vive no tooltip, e sobe para a linha visível quando
 * há falha — problema não pode ficar escondido atrás de um hover.
 *
 * Relógios: `At` e `updatedAt` vêm do relógio do SERVIDOR, e o da máquina do
 * jogador quase nunca bate com ele. A defasagem é medida na chegada de cada
 * payload e descontada — sem isso, um fuso diferente viraria "há 3h".
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { formatAgo } from "@utils/format";
import Clock from "@icons/Clock.vue";
import Warning from "@icons/Warning.vue";

const props = defineProps({
  updatedAt: { type: Number, default: 0 },
  polls: { type: Array, default: () => [] },
  // Cadência da recarga automática de quem nos inclui, para a contagem bater.
  refreshSeconds: { type: Number, default: 10 },
});

const local = () => Math.floor(Date.now() / 1000);

const now = ref(local());
const receivedAt = ref(local());
const offset = ref(0);

let timer = null;

// Cada payload novo reancora as duas referências: o instante local da chegada
// (para detectar servidor mudo) e a defasagem contra o relógio do servidor.
watch(
  () => props.updatedAt,
  (value) => {
    receivedAt.value = local();
    offset.value = value ? receivedAt.value - value : 0;
  },
  { immediate: true },
);

onMounted(() => {
  timer = setInterval(() => {
    now.value = local();
  }, 1000);
});

onUnmounted(() => clearInterval(timer));

/** Agora, no relógio do servidor. */
const serverNow = computed(() => now.value - offset.value);

/** Segundos até a próxima consulta desta plataforma (0 = já venceu). */
function pollNext(poll) {
  if (!poll.At || !poll.Interval) return null;
  return Math.max(poll.At + poll.Interval - serverNow.value, 0);
}

/** Plataformas cuja última consulta falhou. Só elas justificam alarme. */
const failing = computed(() => props.polls.filter((poll) => !poll.Ok));

/**
 * Três ciclos de recarga sem payload novo: a tela deixou de ser confiável.
 * Um ciclo perdido é normal (latência), três seguidos não são.
 */
const silent = computed(
  () => props.updatedAt > 0 && now.value - receivedAt.value > props.refreshSeconds * 3,
);

/** Menor contagem entre as plataformas — é quando algum número pode mudar. */
const nextCollection = computed(() => {
  const values = props.polls.map(pollNext).filter((value) => value !== null);
  return values.length ? Math.min(...values) : null;
});

const status = computed(() => {
  if (silent.value) {
    return {
      alert: true,
      text: `Sem resposta do servidor ${formatAgo(props.updatedAt, serverNow.value)}`,
    };
  }

  if (failing.value.length) {
    const names = failing.value.map((poll) => poll.Platform).join(" e ");
    const retry = Math.min(...failing.value.map((poll) => pollNext(poll) ?? 0));

    return { alert: true, text: `Falha ao consultar ${names} · nova tentativa em ${retry}s` };
  }

  if (nextCollection.value === null) {
    // Abas servidas direto do banco (candidaturas, streamers): não há coleta externa, o que conta
    // é a recarga da própria tela.
    const next = Math.max(props.refreshSeconds - (now.value - receivedAt.value), 0);
    return { alert: false, text: `Atualiza em ${next}s` };
  }

  return {
    alert: false,
    text: nextCollection.value > 0 ? `Próxima coleta em ${nextCollection.value}s` : "Coletando…",
  };
});

/** Detalhe por plataforma, para quem quiser conferir de perto. */
const detail = computed(() =>
  props.polls
    .map((poll) => {
      if (!poll.Ok) return `${poll.Platform}: ${poll.Error || "a última consulta falhou"}`;
      if (poll.Idle) return `${poll.Platform}: nenhum canal ativo`;
      return `${poll.Platform}: consultada ${formatAgo(poll.At, serverNow.value)}, a cada ${poll.Interval}s`;
    })
    // Separador em linha, não quebra: o tooltip é `whitespace-nowrap` e engoliria o \n.
    .join(" · "),
);
</script>

<template>
  <div class="shrink-0 flex items-center text-xs">
    <span
      v-tooltip="detail || 'Cadência de atualização desta tela'"
      :class="['flex items-center gap-1.5', status.alert ? 'text-red-400' : 'text-white/30']"
    >
      <component :is="status.alert ? Warning : Clock" class="size-3.5 min-w-3.5" />
      <span>{{ status.text }}</span>
    </span>
  </div>
</template>
