<script setup>
/**
 * Campo de texto com label flutuante. Design system administrativo já
 * padronizado nos outros painéis desta sessão (crafting/garages/chest/lscustoms).
 */
import { ref } from "vue";
import { theme } from "@stores/theme";
import Container from "./Container.vue";

const props = defineProps({
  label: {},
  modelValue: {},
  placeholder: {},
  type: { default: "text" },
  disabled: { type: Boolean, default: false },
  number: { type: Boolean, default: false },
  step: { default: "any" },
  max: { default: 255 },
  // Limites numéricos opcionais (só fazem sentido com number=true) — sem
  // default, então campos numéricos existentes continuam sem teto/piso.
  // O <input type="number"> nativo não impede digitar além do min/max (só
  // marca :invalid), então o clamp abaixo corrige o valor no mesmo evento —
  // inclusive reescrevendo event.target.value na hora, sem esperar o Vue
  // re-renderizar, pra nunca deixar "233333..." acumular na tela.
  numberMin: {},
  numberMax: {},
  compact: { type: Boolean, default: false },
  // Mascaramento de texto (lib `maska`, ex.: "##:##" pra horário) — só faz
  // sentido com number=false, já que number usa o clamp acima.
  maska: {},
  maskaTokens: {},
});
const emit = defineEmits(["update:modelValue"]);
const inputRef = ref(null);

function onInput(event) {
  let value = event.target.value;

  if (props.number && value !== "" && (props.numberMin !== undefined || props.numberMax !== undefined)) {
    const num = Number(value);
    if (!Number.isNaN(num)) {
      let clamped = num;
      if (props.numberMin !== undefined && clamped < props.numberMin) clamped = props.numberMin;
      if (props.numberMax !== undefined && clamped > props.numberMax) clamped = props.numberMax;
      if (clamped !== num) {
        value = String(clamped);
        event.target.value = value;
      }
    }
  }

  emit("update:modelValue", value);
}

defineExpose({ focus: () => inputRef.value?.focus?.() });
</script>

<template>
  <Container
    :class="[
      'relative transition',
      theme.grayscale ? 'focus-within:ring-white' : 'focus-within:ring-main',
      disabled ? 'opacity-50' : '',
    ]"
  >
    <label
      v-if="!compact"
      class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
    >
      {{ label }}
    </label>
    <input
      ref="inputRef"
      v-maska="!number ? maska : undefined"
      :type="number ? 'number' : type"
      :step="number ? step : undefined"
      :min="number ? numberMin : undefined"
      :max="number ? numberMax : undefined"
      :class="[
        'w-full bg-transparent placeholder:text-white/50',
        compact ? 'py-2.5 px-3 text-center' : 'pt-7 pb-3 px-5',
      ]"
      :placeholder="placeholder"
      :value="modelValue"
      :disabled="disabled"
      :maxlength="number ? undefined : max"
      :data-maska-tokens="!number ? maskaTokens : undefined"
      @input="onInput"
    />
  </Container>
</template>
