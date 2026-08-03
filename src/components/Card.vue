<script setup>
import { useSlots } from "vue";
import { theme } from "@stores/theme";

defineProps({ title: {}, icon: {} });
const slots = useSlots();
</script>

<template>
  <div
    class="bg-white/[0.025] ring-1 ring-white/5 rounded-md p-5 flex flex-col gap-3"
  >
    <div
      v-if="title || slots.header"
      class="flex items-center justify-between gap-2"
    >
      <div class="flex items-center gap-2.5">
        <component
          :is="icon"
          v-if="icon"
          :class="['size-5', theme.grayscale ? 'text-white/60' : 'text-main']"
        />
        <h3 v-if="title" class="font-semibold">{{ title }}</h3>
      </div>
      <slot name="header" />
    </div>
    <slot />
  </div>
</template>
