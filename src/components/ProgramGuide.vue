<script setup>
/**
 * Explicação do programa de parceiros: como funciona, quanto rende, o que cada
 * hierarquia dá e o que é exigido.
 *
 * Todos os números vêm do servidor (`Rules` e `TierThresholds`), nenhum é
 * escrito aqui. Texto fixo envelheceria sozinho: bastaria um admin mudar a
 * duração mínima nas configurações para a tela passar a mentir para quem se
 * candidata — e ninguém iria lembrar de vir corrigir.
 *
 * Serve as duas telas sem candidatura (formulário e "em análise"), que antes
 * eram só um campo de texto no meio do vazio.
 */
import { computed } from "vue";
import { panel } from "@stores/panel";
import { theme } from "@stores/theme";
import { formatNumber } from "@utils/format";
import Info from "@icons/Info.vue";
import Points from "@icons/Points.vue";
import Duration from "@icons/Duration.vue";
import Viewers from "@icons/Viewers.vue";
import Check from "@icons/Check.vue";

const rules = computed(() => panel.rules || {});

const multipliers = computed(() =>
  Array.isArray(rules.value.HourMultipliers) ? rules.value.HourMultipliers : [],
);

/**
 * Exemplo com os parâmetros reais. Uma conta concreta explica a fórmula melhor
 * que a fórmula: "1 ponto por minuto + 0,05 por espectador" é abstrato, "3h com
 * 50 pessoas = 630 pontos" não é.
 */
const example = computed(() => {
  const minutes = 180;
  const viewers = 50;
  const perMinute = Number(rules.value.PointsPerMinute) || 0;
  const weight = Number(rules.value.ViewerWeight) || 0;

  return { hours: minutes / 60, viewers, score: Math.round(minutes * (perMinute + viewers * weight)) };
});

const steps = computed(() => [
  { title: "Envie seus canais", text: "Nome ou URL, em quantas plataformas quiser." },
  { title: "Aguarde a análise", text: "Um administrador aprova ou reprova, sempre com motivo." },
  { title: "Transmita na cidade", text: "Sua audiência é medida enquanto você estiver conectado." },
  {
    title: "Suba de nível",
    text: `Os últimos ${rules.value.TierWindowDays || 30} dias definem seu nível.`,
  },
]);

/** Só os requisitos que estão realmente ativos — mínimo em zero não é regra. */
const requirements = computed(() => {
  const list = [];

  if (Number(rules.value.MinDurationMinutes) > 0) {
    list.push(`Durar pelo menos ${rules.value.MinDurationMinutes} minutos.`);
  }

  if (Number(rules.value.MinViewers) > 0) {
    list.push(`Ter média de ${formatNumber(rules.value.MinViewers)} espectadores ou mais.`);
  }

  if (rules.value.RequiredKeyword) {
    list.push(`Ter "${rules.value.RequiredKeyword}" no título da transmissão.`);
  }

  // O jogo só é conferido onde a plataforma informa a categoria; dizer isso evita o candidato
  // achar que foi reprovado por algo que nem é verificado no canal dele.
  if (rules.value.RequiredGame) {
    list.push(`Estar em "${rules.value.RequiredGame}" na Twitch e na Kick.`);
  }

  if (Number(rules.value.MaxScorePerSession) > 0) {
    list.push(`Cada transmissão rende no máximo ${formatNumber(rules.value.MaxScorePerSession)} pontos.`);
  }

  list.push("A coleta só corre com você conectado na cidade.");
  list.push("Um canal só pode pertencer a um streamer.");

  return list;
});
</script>

<template>
  <div class="h-full flex flex-col gap-4 overflow-hidden">
    <!-- Quatro passos numa linha só: em 2x2 eles ocupavam o dobro da altura e empurravam a tabela
         de níveis para um scroll que escondia justamente o mais alto. -->
    <div class="space-y-2 shrink-0">
      <p class="text-xs uppercase tracking-widest font-bold text-white/40">Como funciona</p>
      <div class="grid grid-cols-4 gap-2">
        <div
          v-for="(step, index) in steps"
          :key="step.title"
          class="py-2.5 px-3 rounded-md ring-1 ring-white/5 bg-white/5"
        >
          <p class="text-xs font-semibold flex items-center gap-2">
            <span
              :class="[
                'size-5 min-w-5 rounded-full flex items-center justify-center text-[0.65rem] font-bold',
                theme.grayscale ? 'bg-white/15 text-white' : 'bg-main/20 text-main',
              ]"
            >
              {{ index + 1 }}
            </span>
            <span class="truncate">{{ step.title }}</span>
          </p>
          <p class="text-[0.7rem] text-white/40 mt-1.5 leading-relaxed">{{ step.text }}</p>
        </div>
      </div>
    </div>

    <div class="space-y-2 shrink-0">
      <p class="text-xs uppercase tracking-widest font-bold text-white/40">Pontuação</p>
      <div class="flex items-center gap-6 py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5">
        <span v-tooltip="'Pontos por minuto transmitido'" class="flex items-center gap-2 text-sm shrink-0">
          <Duration class="size-4 min-w-4 text-white/40" />
          <b>{{ formatNumber(rules.PointsPerMinute) }}</b>
          <span class="text-white/40">por minuto</span>
        </span>
        <span v-tooltip="'Somado por minuto, para cada espectador'" class="flex items-center gap-2 text-sm shrink-0">
          <Viewers class="size-4 min-w-4 text-white/40" />
          <b>{{ rules.ViewerWeight }}</b>
          <span class="text-white/40">por espectador</span>
        </span>
        <span class="text-xs text-white/40 flex items-center gap-1.5 ml-auto">
          <Info class="size-3.5 min-w-3.5" />
          {{ example.hours }}h com {{ example.viewers }} espectadores rendem
          <b class="text-white/70">{{ formatNumber(example.score) }}</b> pontos
        </span>
      </div>

      <!-- Uma regra que paga mais na madrugada só vira incentivo se o candidato souber que existe
           antes de escolher o horário em que transmite. -->
      <div v-if="multipliers.length > 0" class="flex flex-wrap items-center gap-2">
        <span class="text-xs text-white/40">Horários que pagam mais:</span>
        <span
          v-for="(range, index) in multipliers"
          :key="index"
          class="flex items-center gap-1.5 py-1 px-2.5 rounded text-xs font-semibold bg-amber-400/10 text-amber-400 ring-1 ring-amber-400/20"
        >
          <span v-if="range.Name">{{ range.Name }}</span>
          <span class="opacity-70">
            {{ String(range.From).padStart(2, "0") }}h–{{ String(range.To).padStart(2, "0") }}h
          </span>
          <b>{{ range.Multiplier }}×</b>
        </span>
      </div>
    </div>

    <div class="space-y-2 shrink-0">
      <!-- Cabeçalho de colunas em vez de tooltip: os três números por linha não se explicam
           sozinhos, e ter que passar o mouse para descobrir o que é cada um não serve numa tela
           que existe para convencer alguém a entrar. -->
      <div class="flex items-center gap-4 text-xs uppercase tracking-widest font-bold text-white/40">
        <span class="flex-1">Níveis</span>
        <span class="w-20 text-right">Pontos</span>
        <span class="w-24 text-right">Salário</span>
        <span class="w-16 text-right">Mochila</span>
      </div>

      <div class="space-y-1.5">
        <div
          v-for="tier in panel.tiers"
          :key="tier.Tier"
          class="flex items-center gap-4 py-2 px-4 rounded-md ring-1 ring-white/5 bg-white/5 text-sm"
        >
          <span class="flex-1 font-semibold truncate">{{ tier.Name }}</span>
          <span class="w-20 flex items-center justify-end gap-1.5 text-white/50">
            <Points class="size-3.5 min-w-3.5" />{{ formatNumber(tier.Score) }}
          </span>
          <span class="w-24 text-right text-white/50">R$ {{ formatNumber(tier.Salary) }}</span>
          <span class="w-16 text-right text-white/50">+{{ tier.Backpack }} kg</span>
        </div>
      </div>
    </div>

    <div class="flex-1 space-y-2 overflow-hidden">
      <p class="text-xs uppercase tracking-widest font-bold text-white/40">
        Para a transmissão contar
      </p>
      <!-- Duas colunas: em lista única, seis regras curtas gastavam o dobro da altura. -->
      <ul class="grid grid-cols-2 gap-x-6 gap-y-1">
        <li
          v-for="rule in requirements"
          :key="rule"
          class="flex items-start gap-2 text-xs text-white/40 leading-relaxed"
        >
          <Check :class="['size-3.5 min-w-3.5 mt-0.5', theme.grayscale ? 'text-white/50' : 'text-main']" />
          <span>{{ rule }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
