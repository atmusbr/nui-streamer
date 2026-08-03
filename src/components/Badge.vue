<script setup>
import { computed } from "vue";

const props = defineProps({
  text: {},
  // success | warning | danger | info | default
  type: { default: "default" },
});

const variants = {
  success: "bg-green-500/15 text-green-400",
  warning: "bg-amber-500/15 text-amber-400",
  danger: "bg-red-500/15 text-red-400",
  info: "bg-indigo-500/15 text-indigo-400",
  purple: "bg-purple-500/15 text-purple-400",
  default: "bg-white/10 text-white/60",
};
const cls = computed(() => variants[props.type] || variants.default);
</script>

<template>
  <span
    :class="[
      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap',
      cls,
    ]"
  >
    <slot>{{ text }}</slot>
  </span>
</template>
