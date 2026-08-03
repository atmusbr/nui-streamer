<script setup>
import { ref } from "vue";
import { theme } from "@stores/theme";
import Container from "./Container.vue";

defineProps({
  label: {},
  modelValue: {},
  placeholder: {},
  type: { default: "text" },
  disabled: { type: Boolean, default: false },
});
const emit = defineEmits(["update:modelValue"]);

const inputRef = ref(null);

function onInput(e) {
  emit("update:modelValue", e.target.value);
}

defineExpose({
  focus() {
    inputRef.value?.focus();
  },
});
</script>

<template>
  <Container
    :class="[
      'relative transition overflow-hidden',
      theme.grayscale ? 'focus-within:ring-white' : 'focus-within:ring-main',
    ]"
  >
    <label
      class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
      >{{ label }}</label
    >
    <input
      ref="inputRef"
      :type="type"
      class="w-full pt-7 pb-3 px-5 bg-transparent placeholder:text-white/50"
      :placeholder="placeholder"
      :value="modelValue"
      @input="onInput"
      :disabled="disabled"
    />
  </Container>
</template>
