<script setup>
/**
 * Seletor de item com busca, sobre o catálogo do vRP (@stores/theme
 * itemCatalog, derivado de Theme.items). Usado pelos Loots no LootDialog.
 * Usa o Dropdown.vue (Teleport + `dialogIgnore`, então funciona corretamente
 * aninhado dentro do Dialog.vue). Mirror de crafting/ItemSelect.vue.
 */
import { computed, ref, watch } from "vue";
import { theme, getItemImage } from "@stores/theme";
import Container from "@components/Container.vue";
import SearchInput from "@components/SearchInput.vue";
import Dropdown from "@components/Dropdown.vue";
import Empty from "@components/Empty.vue";
import ChevronDown from "@icons/ChevronDown.vue";

const props = defineProps({
  modelValue: { default: "" },
  catalog: { type: Array, default: () => [] },
  label: { default: "Item" },
  placeholder: { default: "Selecione um item..." },
  compact: { type: Boolean, default: false },
});
const emit = defineEmits(["update:modelValue"]);

const search = ref("");

const selectedName = computed(
  () => props.catalog.find((entry) => entry.Item === props.modelValue)?.Name || "",
);
const selectedImage = computed(() =>
  props.modelValue ? getItemImage(props.modelValue) : null,
);

function onImageError(e) {
  e.target.style.display = "none";
}

const filtered = computed(() => {
  const q = search.value.toLowerCase().trim();
  const list = props.catalog.filter(
    (entry) =>
      !q ||
      entry.Name.toLowerCase().includes(q) ||
      entry.Item.toLowerCase().includes(q),
  );
  return q ? list : list.slice(0, 150);
});

function select(entry, close) {
  emit("update:modelValue", entry.Item);
  close();
}

watch(
  () => props.modelValue,
  () => (search.value = ""),
);
</script>

<template>
  <Dropdown>
    <template #trigger="{ isOpen }">
      <Container
        :class="[
          'relative z-0 w-full transition',
          compact ? 'py-2 px-2.5' : 'pl-5 pr-5 pt-7 pb-3',
          isOpen ? (theme.grayscale ? '!ring-white' : '!ring-main') : '',
        ]"
      >
        <label
          v-if="!compact"
          class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
        >
          {{ label }}
        </label>
        <div class="flex items-center gap-2">
          <img
            v-if="selectedImage"
            :src="selectedImage"
            loading="lazy"
            class="size-5 min-w-5"
            @error="onImageError"
          />
          <p :class="['flex-1 truncate', !selectedName ? 'text-white/40' : '']">
            {{ selectedName || placeholder }}
          </p>
          <ChevronDown class="text-white/50 size-4 min-w-4 shrink-0" />
        </div>
      </Container>
    </template>
    <template #content="{ close: closeDropdown }">
      <div class="bg-from ring-1 p-2 ring-white/5 rounded-lg mt-1 w-full space-y-2">
        <SearchInput v-model="search" placeholder="Buscar item..." />
        <div class="max-h-48 overflow-hidden overflow-y-auto scrollbar-hide space-y-0.5">
          <Empty v-if="filtered.length === 0" text="Nenhum item encontrado." />
          <button
            v-for="entry in filtered"
            :key="entry.Item"
            type="button"
            :class="[
              'w-full text-left rounded py-1.5 px-3 cursor-pointer ring-1 transition text-sm flex items-center gap-2',
              entry.Item === modelValue
                ? theme.grayscale
                  ? 'bg-white text-from ring-white'
                  : 'bg-main text-mainText ring-main'
                : 'text-white/60 ring-transparent hover:bg-white/10 hover:text-white',
            ]"
            @click="select(entry, closeDropdown)"
          >
            <img
              v-if="getItemImage(entry.Item)"
              :src="getItemImage(entry.Item)"
              loading="lazy"
              class="size-5 min-w-5"
              @error="onImageError"
            />
            <span class="truncate">{{ entry.Name }}</span>
          </button>
        </div>
      </div>
    </template>
  </Dropdown>
</template>
