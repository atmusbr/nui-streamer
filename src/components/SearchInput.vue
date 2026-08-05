<script setup>
import { ref } from "vue";
import Search from "@icons/Search.vue";
import { theme } from "@stores/theme";

defineProps({
  modelValue: {},
  placeholder: { default: "Buscar..." },
  type: { default: "text" },
  disabled: { type: Boolean, default: false },
  max: { default: 255 },
});
const emit = defineEmits(["update:modelValue"]);
const inputRef = ref(null);

defineExpose({ focus: () => inputRef.value?.focus?.() });
</script>

<template>
  <div class="relative">
    <Search
      class="absolute top-1/2 left-4 -translate-y-1/2 size-4 text-white/50 pointer-events-none"
    />
    <input
      ref="inputRef"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :class="[
        'w-full bg-white/5 ring-1 ring-white/10 rounded-md py-2 pl-10 pr-4 placeholder:text-white/50 transition',
        theme.grayscale ? 'focus:ring-white' : 'focus:ring-main',
      ]"
      @input="emit('update:modelValue', $event.target.value)"
    />
  </div>
</template>
