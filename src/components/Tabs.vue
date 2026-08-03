<script setup>
import { theme } from "@stores/theme";

defineProps({
  modelValue: {},
  tabs: { default: () => [] },
});
const emit = defineEmits(["update:modelValue"]);
</script>

<template>
  <div
    class="inline-flex items-center gap-1 bg-white/[0.015] p-1 rounded-lg ring-1 ring-white/5"
  >
    <button
      v-for="tab in tabs"
      :key="tab.Value"
      type="button"
      @click="emit('update:modelValue', tab.Value)"
      :class="[
        'flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors',
        modelValue === tab.Value
          ? theme.grayscale
            ? 'bg-white text-from'
            : 'bg-main text-mainText'
          : 'text-white/50 hover:text-white hover:bg-white/5',
      ]"
    >
      <component :is="tab.icon" v-if="tab.icon" class="size-4" />
      {{ tab.Label }}
    </button>
  </div>
</template>
