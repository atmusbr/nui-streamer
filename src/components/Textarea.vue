<script setup>
/**
 * Campo de texto longo, no mesmo visual do Input (rótulo flutuante no topo,
 * mesma moldura) para os dois não destoarem quando ficam empilhados no mesmo
 * formulário.
 *
 * O contador de caracteres existe porque o servidor trunca em `max`: sem ele o
 * jogador escreveria mais do que vai ser gravado e só descobriria depois.
 */
import { theme } from "@stores/theme";
import Container from "@components/Container.vue";

const props = defineProps({
  modelValue: { default: "" },
  label: {},
  placeholder: {},
  disabled: { type: Boolean, default: false },
  rows: { default: 4 },
  max: { default: 500 },
});

const emit = defineEmits(["update:modelValue"]);

function onInput(event) {
  const value = event.target.value.slice(0, props.max);

  // Reescreve o campo na hora quando o corte acontece, sem esperar o Vue
  // re-renderizar — senão o texto extra pisca na tela antes de sumir.
  if (event.target.value !== value) event.target.value = value;

  emit("update:modelValue", value);
}
</script>

<template>
  <Container
    :class="[
      'relative transition',
      theme.grayscale ? 'focus-within:ring-white' : 'focus-within:ring-main',
      disabled ? 'opacity-50' : '',
    ]"
  >
    <label v-if="label" class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none">
      {{ label }}
    </label>
    <textarea
      :rows="rows"
      class="w-full bg-transparent resize-none scrollbar-hide pt-7 pb-6 px-5 placeholder:text-white/50"
      :placeholder="placeholder"
      :value="modelValue"
      :disabled="disabled"
      :maxlength="max"
      @input="onInput"
    />
    <p class="absolute bottom-2 right-5 text-white/30 text-xs pointer-events-none">
      {{ String(modelValue || "").length }}/{{ max }}
    </p>
  </Container>
</template>
