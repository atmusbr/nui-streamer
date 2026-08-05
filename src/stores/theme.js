import { computed, ref } from "vue";
import itemImage from "@utils/itemImage";
import { formatKey } from "@utils/format";

/**
 * Estado reativo de tema, compartilhado por toda a aplicação. Preenchido por
 * `registerTheme` (cores dinâmicas, escala de cinza) e por `items` (lido
 * direto de vRP.Theme.items = ListItem) — usado pelo ItemSelect/Tooltip dos
 * Loots, sem precisar de um callback dedicado no server (o catálogo inteiro
 * já vem de graça no Theme que todo painel já busca).
 */
export const theme = ref({
  grayscale: false,
  items: {},
  currency: "R$",
});

const getBase = (key) => String(key || "").split("-")[0];

export const getItemDef = (key) => (theme.value.items || {})[getBase(key)] || null;

export const getItemName = (key) => getItemDef(key)?.Name || formatKey(key);

export const getItemImage = (key) => {
  const def = getItemDef(key);
  return def?.Index != null ? itemImage(def.Index) : null;
};

/** Catálogo `[{Item, Name}]` pro ItemSelect — derivado direto de theme.value.items. */
export const itemCatalog = computed(() =>
  Object.entries(theme.value.items || {}).map(([Item, Data]) => ({
    Item,
    Name: Data?.Name || Item,
  })),
);
