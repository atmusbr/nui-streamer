<script setup>
/**
 * Ícone da plataforma, resolvido pelo nome que o servidor manda na coluna
 * `Platform`. Fica num componente em vez de um import direto porque a plataforma
 * é dado, não escolha da tela: acrescentar uma é registrar o ícone aqui.
 *
 * `Broadcast` é o fallback para uma plataforma sem ícone próprio — melhor um
 * genérico do que um buraco no layout.
 */
import { computed } from "vue";
import Twitch from "@icons/Twitch.vue";
import Kick from "@icons/Kick.vue";
import Youtube from "@icons/Youtube.vue";
import Tiktok from "@icons/Tiktok.vue";
import Broadcast from "@icons/Broadcast.vue";

const props = defineProps({
  platform: { type: String, default: "" },
});

const ICONS = { Twitch, Kick, Youtube, Tiktok };

const icon = computed(() => ICONS[props.platform] || Broadcast);
</script>

<!-- Sem `title` aqui: o atributo num <svg> inline não vira tooltip em nenhum navegador. Onde o
     ícone aparece sozinho, quem carrega o title é o elemento que o envolve. -->
<template>
  <component :is="icon" />
</template>
