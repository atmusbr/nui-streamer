<script setup>
import { theme } from "@stores/theme";
import vTooltip from "@directives/tooltip";
import Eye from "@icons/Eye.vue";
import Edit from "@icons/Edit.vue";
import Trash from "@icons/Trash.vue";

const props = defineProps({
  type: {},
  icon: {},
  to: {},
  params: {},
  tooltip: {},
  disabled: { type: Boolean, default: false },
});

let defaultIcon = Eye;
let classes =
  "bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-white";
let defaultTooltip = "Mais detalhes";

switch (props.type) {
  case "primary":
    defaultIcon = Eye;
    classes = theme.value.grayscale
      ? "bg-white/20 text-white hover:bg-white hover:text-from"
      : "bg-main/20 text-main hover:bg-main hover:text-mainText";
    defaultTooltip = "Mais detalhes";
    break;
  case "secondary":
    defaultIcon = Eye;
    classes =
      "bg-indigo-500/20 text-indigo-500 hover:bg-indigo-500 hover:text-white";
    defaultTooltip = "Mais detalhes";
    break;
  case "show":
    defaultIcon = Eye;
    classes =
      "bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-white";
    defaultTooltip = "Mais detalhes";
    break;
  case "edit":
    defaultIcon = Edit;
    classes =
      "bg-green-500/20 text-green-500 hover:bg-green-500 hover:text-white";
    defaultTooltip = "Editar";
    break;
  case "destroy":
    defaultIcon = Trash;
    classes = "bg-red-500/20 text-red-500 hover:bg-red-500 hover:text-white";
    defaultTooltip = "Remover";
    break;
}
</script>

<template>
  <component
    :is="to ? 'router-link' : 'button'"
    v-tooltip="tooltip || defaultTooltip"
    :to="to ? { name: to, params: params } : undefined"
    :class="[
      'w-7 h-7 min-w-7 rounded-md flex items-center justify-center transition-colors disabled:bg-white/10 disabled:text-white/30 disabled:hover:bg-white/15 disabled:cursor-not-allowed',
      classes,
    ]"
    :disabled="disabled"
  >
    <component :is="icon || defaultIcon" class="size-4" />
  </component>
</template>
