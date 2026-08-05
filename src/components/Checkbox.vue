<script setup>
import { theme } from "@stores/theme";
import Check from "@icons/Check.vue";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  label: {},
  disabled: { type: Boolean, default: false },
});
const emit = defineEmits(["update:modelValue"]);

const toggle = () => {
  if (!props.disabled) emit("update:modelValue", !props.modelValue);
};
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    @click="toggle"
    class="flex items-center gap-2.5 disabled:opacity-50 disabled:cursor-default cursor-pointer"
  >
    <span
      :class="[
        'size-5 rounded-md flex items-center justify-center ring-1 transition-colors',
        modelValue
          ? theme.grayscale
            ? 'bg-white ring-white text-from'
            : 'bg-main ring-main text-mainText'
          : 'bg-white/[0.025] ring-white/10 text-transparent',
      ]"
    >
      <Check class="size-3.5" />
    </span>
    <span v-if="label" class="text-sm text-white/80">{{ label }}</span>
  </button>
</template>
