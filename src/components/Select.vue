<script setup>
import {
  ref,
  computed,
  useTemplateRef,
  inject,
  onMounted,
  onBeforeUnmount,
  watch,
  nextTick,
} from "vue";
import { useWindowSize, useElementBounding, useDebounceFn } from "@vueuse/core";
import { useSettingsStore } from "@stores/settings";
import { theme } from "@stores/theme";
import Container from "./Container.vue";
import Spinner from "@icons/Spinner.vue";
import ChevronDown from "@icons/ChevronDown.vue";
import Close from "@icons/Close.vue";

const props = defineProps({
  label: {},
  disabled: { type: Boolean, default: false },
  options: { default: () => [] },
  placeholder: { default: "Selecione uma opção" },
  searchPlaceholder: {},
  params: { default: () => [] },
  hideSearch: { type: Boolean },
  modelValue: {},
  sort: { type: Function, default: (a, b) => a.Label.localeCompare(b.Label) },
  multiple: { type: Boolean, default: false },
  search: {},
});
const emit = defineEmits(["update:modelValue"]);

const settings = useSettingsStore();
const inputSearch = useTemplateRef("inputSearch");
const loading = ref(false);
const items = ref(props.options || []);
const query = ref("");
const selected = ref(props.multiple ? [] : null);
const isOpen = ref(false);
const selectRef = useTemplateRef("selectRef");
const dropdownRef = useTemplateRef("dropdownRef");
const dialogIgnore = inject("dialogIgnore", []);

const setSelected = (value) => {
  if (value !== undefined)
    if (value !== null) {
      if (props.multiple && Array.isArray(value)) {
        const list = value
          .map((v) => items.value.find((i) => i.Value === v))
          .filter(Boolean);
        return void (selected.value = list);
      }
      if (!props.multiple && !Array.isArray(value)) {
        const found = items.value.find((i) => i.Value === value);
        if (found) selected.value = found;
        else {
          if (
            selected.value &&
            !Array.isArray(selected.value) &&
            selected.value.Value === value
          )
            return;
          selected.value = null;
        }
        return;
      }
      selected.value = props.multiple ? [] : null;
    } else selected.value = props.multiple ? [] : null;
  else selected.value = props.multiple ? [] : null;
};

watch(
  () => props.modelValue,
  (value) => {
    if (value !== undefined) setSelected(value);
  },
  { immediate: true },
);

watch(
  () => props.options,
  (value) => {
    items.value = [...value];
    if (props.multiple && Array.isArray(selected.value))
      selected.value = selected.value.filter((s) =>
        value.some((o) => o.Value === s.Value),
      );
    else if (
      !props.multiple &&
      selected.value &&
      !Array.isArray(selected.value)
    ) {
      if (
        !value.find((o) => o.Value === selected.value.Value) &&
        value.length > 0
      )
        selected.value = null;
    }
  },
);

const isSelected = (option) =>
  props.multiple && Array.isArray(selected.value)
    ? selected.value.some((s) => s.Value === option.Value)
    : selected.value &&
      !Array.isArray(selected.value) &&
      selected.value.Value === option.Value;

const filtered = computed(() =>
  items.value.filter((i) => i.Label.toLowerCase().includes(query.value)),
);

const displayLabel = computed(() =>
  props.multiple || !selected.value || Array.isArray(selected.value)
    ? props.placeholder
    : selected.value.Label || props.placeholder,
);

const isEmpty = computed(() =>
  props.multiple
    ? Array.isArray(selected.value) && selected.value.length === 0
    : !selected.value || Array.isArray(selected.value) || !selected.value.Label,
);

const { width, height } = useWindowSize();
const { top, bottom, left, width: elWidth } = useElementBounding(selectRef);
const styles = ref({});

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

const toggle = async (e) => {
  if (props.disabled) return;
  if (e.target instanceof HTMLElement && e.target.closest("#remove-item"))
    return;
  e.preventDefault();
  e.stopPropagation();
  isOpen.value = !isOpen.value;
  if (isOpen.value) {
    await nextTick();
    updatePosition();
  }
};

defineExpose({
  clearSelection: () => {
    selected.value = props.multiple ? [] : null;
    emit("update:modelValue", props.multiple ? [] : null);
  },
});

const onMouseDown = (e) => {
  if (
    e.target instanceof Node &&
    selectRef.value &&
    dropdownRef.value &&
    !selectRef.value.contains(e.target) &&
    !dropdownRef.value.contains(e.target)
  )
    isOpen.value = false;
};

const onScroll = (e) => {
  if (
    e.target instanceof Node &&
    isOpen.value &&
    !(dropdownRef.value && dropdownRef.value.contains(e.target))
  )
    isOpen.value = false;
};

onMounted(() => {
  if (props.modelValue !== undefined) setSelected(props.modelValue);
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

watch(isOpen, async (value) => {
  if (!value) {
    if (!(props.options && props.options.length !== 0)) items.value = [];
    document.removeEventListener("scroll", onScroll, true);
  }
  await nextTick();
  const el = dropdownRef.value;
  if (el) {
    if (value) {
      dialogIgnore.push(el);
      updatePosition();
      if (!props.hideSearch && inputSearch.value) inputSearch.value.focus();
      setTimeout(() => {
        document.addEventListener("scroll", onScroll, true);
      }, 100);
    } else {
      const i = dialogIgnore.indexOf(el);
      if (i !== -1) dialogIgnore.splice(i, 1);
    }
    query.value = "";
  }
});

const debouncedSearch = useDebounceFn(async (value) => {
  loading.value = true;
  if (!value) {
    items.value = [];
    loading.value = false;
    return;
  }
  let result = [];
  result = props.search
    ? await props.search(value, ...props.params)
    : await settings.searchUser(value);
  items.value = result;
  loading.value = false;
}, 250);

watch(query, (value) => {
  if (!(!props.search && props.options && props.options.length !== 0))
    debouncedSearch(value);
});

const useAsyncItems = () =>
  props.search || !props.options || props.options.length === 0;

const removeItem = (index, e) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  if (!props.disabled && props.multiple && Array.isArray(selected.value)) {
    selected.value.splice(index, 1);
    emit(
      "update:modelValue",
      selected.value.map((s) => s.Value),
    );
  }
};

const selectOption = (option) => {
  if (props.multiple) {
    if (!Array.isArray(selected.value)) selected.value = [];
    const index = selected.value.findIndex((s) => s.Value === option.Value);
    if (index >= 0) selected.value.splice(index, 1);
    else selected.value.push(option);
    emit(
      "update:modelValue",
      selected.value.map((s) => s.Value),
    );
  } else {
    selected.value = option;
    isOpen.value = false;
    emit("update:modelValue", option.Value);
  }
};
</script>

<template>
  <div ref="selectRef" class="w-full relative">
    <Container
      :class="[
        'relative z-0 w-full pl-5 pt-7 pb-3 transition',
        [
          isOpen ? (theme.grayscale ? '!ring-white' : '!ring-main') : '',
          { 'cursor-pointer': !disabled },
        ],
      ]"
      @click="toggle"
    >
      <label
        class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
        >{{ label }}</label
      >
      <div v-if="multiple" class="flex items-center flex-wrap gap-1">
        <div
          v-if="Array.isArray(selected) && selected.length <= 0"
          class="py-1 text-white/50"
        >
          {{ placeholder }}
        </div>
        <div
          v-for="(item, index) in (Array.isArray(selected)
            ? selected
            : []
          ).sort(sort)"
          :key="index"
          class="bg-white/[0.025] ring-1 ring-white/5 rounded py-1 pl-1.5 pr-1 flex items-center gap-0.5"
        >
          <p>{{ item.Label }}</p>
          <Close
            :class="[
              'size-5 min-w-5 text-white/50 p-1',
              [disabled ? '' : 'transition-colors hover:text-white'],
            ]"
            id="remove-item"
            @click="removeItem(index, $event)"
          />
        </div>
      </div>
      <div
        v-else
        :class="['w-full pr-10 rounded truncate', { 'text-white/50': isEmpty }]"
      >
        {{ displayLabel }}
      </div>
      <div class="absolute inset-y-0 right-0 flex items-center pr-5">
        <ChevronDown class="size-4 text-white/50" aria-hidden="true" />
      </div>
    </Container>
    <Transition name="fade-down" mode="out-in">
      <Teleport v-if="isOpen" to="body">
        <div
          :style="styles"
          class="absolute z-[9999] bg-from ring-1 p-2 ring-white/5 after:absolute after:top-0 after:left-0 after:w-full after:h-full after:bg-white/[0.025] after:z-0 space-y-1 animate-fade-in rounded-lg mt-2 flex flex-col items-stretch max-h-64"
          ref="dropdownRef"
        >
          <div v-if="!hideSearch">
            <input
              ref="inputSearch"
              type="text"
              class="relative z-10 w-full bg-white/[0.025] ring-1 ring-white/5 rounded py-1.5 px-3 placeholder:text-white/50"
              :placeholder="searchPlaceholder"
              v-model="query"
            />
          </div>
          <div
            v-if="loading"
            class="w-full h-24 flex items-center justify-center text-center gap-4 text-white/50"
          >
            <Spinner class="w-6 h-6 min-w-6" />
            <p>Buscando</p>
          </div>
          <div
            v-else-if="
              query && (useAsyncItems() ? items : filtered).length <= 0
            "
            class="w-full h-24 flex items-center justify-center text-center text-white/50"
          >
            Nada encontrado
          </div>
          <div
            v-else
            class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-0.5"
          >
            <div
              v-for="(option, index) in (useAsyncItems()
                ? items
                : filtered
              ).sort(sort)"
              :key="index"
              @click="selectOption(option)"
              :class="[
                'relative z-10 rounded py-1.5 px-3 cursor-pointer ring-1 transition truncate',
                isSelected(option)
                  ? theme.grayscale
                    ? 'bg-white text-from ring-white'
                    : 'bg-main ring-main text-mainText'
                  : theme.grayscale
                    ? 'text-white/50 ring-transparent hover:bg-white/10 hover:ring-white/50 hover:text-white'
                    : 'text-white/50 ring-transparent hover:bg-main/10 hover:ring-main/50 hover:text-white',
              ]"
            >
              {{ option.Label }}
            </div>
          </div>
        </div>
      </Teleport>
    </Transition>
  </div>
</template>
