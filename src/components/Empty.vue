<script setup>
import NoSignal from "@icons/NoSignal.vue";

defineProps({ text: { default: "Nada por aqui" } });
</script>

<template>
  <div
    class="size-full flex flex-col items-center justify-center gap-4 text-white/50"
  >
    <NoSignal class="size-10" />
    <p>{{ text }}</p>
    <slot />
  </div>
</template>
