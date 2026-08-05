<script setup>
import {
  ref,
  useTemplateRef,
  onMounted,
  onBeforeUnmount,
  watch,
  nextTick,
} from "vue";
import { useWindowSize, useElementBounding } from "@vueuse/core";
import { dialogIgnore } from "@utils/dialogIgnore";
import Container from "./Container.vue";

const props = defineProps({ disabled: { type: Boolean, default: false } });
const emit = defineEmits(["update:show"]);

const disabled = props.disabled;
const isOpen = ref(false);
const selectRef = useTemplateRef("selectRef");
const dropdownRef = useTemplateRef("dropdownRef");
const styles = ref({});
const { width, height } = useWindowSize();
const { top, bottom, left, width: elWidth } = useElementBounding(selectRef);

const updatePosition = () => {
  if (selectRef.value) {
    const rect = selectRef.value.getBoundingClientRect();
    styles.value = {
      top: `${rect.bottom}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
    };
  }
};

/**
 * dropdownRef só existe no DOM depois que o Vue termina de renderizar a
 * mudança de isOpen — por isso o registro/remoção em dialogIgnore é feito
 * aqui, de forma imperativa (nextTick pra abrir, leitura síncrona ANTES de
 * fechar), em vez de um watch(isOpen) com flush padrão ('pre'), que dispara
 * antes do DOM atualizar e pegaria dropdownRef.value ainda nulo.
 */
async function registerOpen() {
  await nextTick();
  updatePosition();
  if (dropdownRef.value) dialogIgnore.push(dropdownRef.value);
  setTimeout(() => {
    document.addEventListener("scroll", onScroll, true);
  }, 100);
}

function unregisterOpen(el) {
  if (!el) return;
  const i = dialogIgnore.indexOf(el);
  if (i !== -1) dialogIgnore.splice(i, 1);
  document.removeEventListener("scroll", onScroll, true);
}

const toggle = async (e) => {
  if (disabled) return;
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  if (isOpen.value) {
    const el = dropdownRef.value;
    isOpen.value = false;
    emit("update:show", false);
    unregisterOpen(el);
  } else {
    isOpen.value = true;
    emit("update:show", true);
    await registerOpen();
  }
};

const open = async () => {
  if (disabled || isOpen.value) return;
  isOpen.value = true;
  emit("update:show", true);
  await registerOpen();
};

const close = () => {
  if (!isOpen.value) return;
  const el = dropdownRef.value;
  isOpen.value = false;
  emit("update:show", false);
  unregisterOpen(el);
};

defineExpose({ open, close, toggle });

const onMouseDown = (e) => {
  if (
    e.target instanceof Node &&
    selectRef.value &&
    dropdownRef.value &&
    !selectRef.value.contains(e.target) &&
    !dropdownRef.value.contains(e.target)
  )
    close();
};

const onScroll = (e) => {
  if (
    e.target instanceof Node &&
    isOpen.value &&
    !(dropdownRef.value && dropdownRef.value.contains(e.target))
  )
    close();
};

onMounted(() => {
  document.addEventListener("mousedown", onMouseDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("mousedown", onMouseDown);
  document.removeEventListener("scroll", onScroll, true);
  const el = dropdownRef.value;
  if (el) {
    const i = dialogIgnore.indexOf(el);
    if (i !== -1) dialogIgnore.splice(i, 1);
  }
});

watch([width, height, top, bottom, left, elWidth], () => {
  if (isOpen.value) updatePosition();
});
</script>

<template>
  <div ref="selectRef" class="w-full relative">
    <div @click="toggle" :class="{ 'cursor-pointer': !disabled }">
      <slot
        name="trigger"
        :is-open="isOpen"
        :open="open"
        :close="close"
        :toggle="toggle"
      >
        <Container class="relative z-0 w-full pl-5 pt-3 pb-3">
          <div class="text-white">Abrir</div>
        </Container>
      </slot>
    </div>
    <Transition name="fade-down" mode="out-in">
      <Teleport v-if="isOpen" to="body">
        <div :style="styles" ref="dropdownRef" class="absolute z-[9999]">
          <slot
            name="content"
            :is-open="isOpen"
            :open="open"
            :close="close"
            :toggle="toggle"
          >
            <div class="bg-from ring-1 p-2 ring-white/5 rounded"
              >Conteúdo do Dropdown</div
            >
          </slot>
        </div>
      </Teleport>
    </Transition>
  </div>
</template>
