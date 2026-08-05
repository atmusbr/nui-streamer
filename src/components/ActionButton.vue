<script setup>
import { theme } from "@stores/theme";
import vTooltip from "@directives/tooltip";
import Eye from "@icons/Eye.vue";
import Edit from "@icons/Edit.vue";
import Trash from "@icons/Trash.vue";

const props = defineProps({
  type: {},
  icon: {},
  tooltip: {},
  disabled: { type: Boolean, default: false },
  outline: { type: Boolean, default: false },
  // "sm" (padrão, 28px — botão de ação em linha de lista) | "md" (40px —
  // combina com a altura de SearchInput/Input quando fica ao lado deles).
  size: { default: "sm" },
});

let defaultIcon = Eye;
let classes = "";
let defaultTooltip = "Mais detalhes";

switch (props.type) {
  case "primary":
    defaultIcon = Eye;
    classes = props.outline
      ? theme.value.grayscale
        ? "ring-1 ring-white text-white hover:bg-white hover:text-from"
        : "ring-1 ring-main text-main hover:bg-main hover:text-mainText"
      : theme.value.grayscale
        ? "bg-white/20 text-white hover:bg-white hover:text-from"
        : "bg-main/20 text-main hover:bg-main hover:text-mainText";
    defaultTooltip = "Mais detalhes";
    break;
  case "secondary":
    defaultIcon = Eye;
    classes = props.outline
      ? "ring-1 ring-indigo-500 text-indigo-500 hover:bg-indigo-500 hover:text-white"
      : "bg-indigo-500/20 text-indigo-500 hover:bg-indigo-500 hover:text-white";
    defaultTooltip = "Mais detalhes";
    break;
  case "tertiary":
    defaultIcon = Eye;
    classes = props.outline
      ? "ring-1 ring-white/50 text-white/80 hover:bg-white hover:text-from"
      : "bg-white/20 text-white/80 hover:bg-white hover:text-from";
    defaultTooltip = "Mais detalhes";
    break;
  case "show":
    defaultIcon = Eye;
    classes = props.outline
      ? "ring-1 ring-amber-500 text-amber-500 hover:bg-amber-500 hover:text-white"
      : "bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-white";
    defaultTooltip = "Mais detalhes";
    break;
  case "edit":
    defaultIcon = Edit;
    classes = props.outline
      ? "ring-1 ring-green-500 text-green-500 hover:bg-green-500 hover:text-white"
      : "bg-green-500/20 text-green-500 hover:bg-green-500 hover:text-white";
    defaultTooltip = "Editar";
    break;
  case "destroy":
    defaultIcon = Trash;
    classes = props.outline
      ? "ring-1 ring-red-500 text-red-500 hover:bg-red-500 hover:text-white"
      : "bg-red-500/20 text-red-500 hover:bg-red-500 hover:text-white";
    defaultTooltip = "Remover";
    break;
}
</script>

<template>
  <button
    type="button"
    v-tooltip="tooltip || defaultTooltip"
    :class="[
      'rounded-md flex items-center justify-center transition-colors disabled:text-white/30 disabled:cursor-not-allowed',
      size === 'md' ? 'w-10 h-10 min-w-10' : 'w-7 h-7 min-w-7',
      [
        classes,
        outline
          ? 'disabled:ring-1 disabled:ring-white/10 disabled:hover:ring-white/15'
          : 'disabled:bg-white/10 disabled:hover:bg-white/15',
      ],
    ]"
    :disabled="disabled"
  >
    <component :is="icon || defaultIcon" class="size-4" />
  </button>
</template>
