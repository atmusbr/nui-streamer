<script setup>
/**
 * Gestão do catálogo da loja e da fila de entregas.
 *
 * A fila existe porque a entrega automática pode falhar por motivo legítimo —
 * mochila cheia, ou item de tipo "manual" que sempre depende de alguém. Nesses
 * casos o resgate NÃO é desfeito: o pedido fica pendente aqui e o admin
 * resolve. Estornar seria pior, porque o jogador poderia ter recebido metade.
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme, itemCatalog, getItemName, getItemImage } from "@stores/theme";
import { panel, pushDialog, popDialog } from "@stores/panel";
import { formatNumber, formatRelative } from "@utils/format";
import Empty from "@components/Empty.vue";
import Input from "@components/Input.vue";
import Dialog from "@components/Dialog.vue";
import Checkbox from "@components/Checkbox.vue";
import ActionButton from "@components/ActionButton.vue";
import ItemSelect from "@components/ItemSelect.vue";
import Points from "@icons/Points.vue";
import Shop from "@icons/Shop.vue";
import Check from "@icons/Check.vue";
import Trash from "@icons/Trash.vue";
import Plus from "@icons/Plus.vue";
import Edit from "@icons/Edit.vue";
import Stock from "@icons/Stock.vue";
import Limit from "@icons/Limit.vue";
import Infinity from "@icons/Infinity.vue";

const items = ref([]);
const orders = ref([]);
const editing = ref(null);
const saving = ref(false);
const removing = ref(null);
const savingRemove = ref(false);

let timer = null;

watch(editing, (value) => (value ? pushDialog() : popDialog()));
watch(removing, (value) => (value ? pushDialog() : popDialog()));

async function load() {
  const shop = (await fetchNui("Shop", {})) || {};
  items.value = Array.isArray(shop.Items) ? shop.Items : [];
  orders.value = (await fetchNui("ShopOrders", {})) || [];
  if (!Array.isArray(orders.value)) orders.value = [];
}

/**
 * No banco, Stock -1 significa ilimitado. No formulário isso vira um checkbox e
 * o campo fica vazio: "-1" num campo de estoque não quer dizer nada para quem lê.
 */
function openEdit(item) {
  editing.value = item
    ? { ...item, Stock: item.Stock < 0 ? "" : item.Stock, Unlimited: item.Stock < 0 }
    : {
        Item: "",
        Category: "Geral",
        Cost: 1000,
        Amount: 1,
        Stock: "",
        Unlimited: true,
        PerPlayer: 0,
        Enabled: true,
      };
}

// Marcar "ilimitado" limpa o estoque; desmarcar devolve um valor editável, para o campo nunca
// ficar vazio e habilitado ao mesmo tempo.
watch(
  () => editing.value?.Unlimited,
  (value) => {
    if (!editing.value) return;
    if (value) editing.value.Stock = "";
    else if (editing.value.Stock === "") editing.value.Stock = 0;
  },
);

async function confirmEdit() {
  saving.value = true;
  try {
    const payload = {
      ...editing.value,
      Stock: editing.value.Unlimited ? -1 : Number(editing.value.Stock) || 0,
    };
    const response = await fetchNui("SaveShopItem", payload);

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível salvar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    editing.value = null;
    await load();
  } finally {
    saving.value = false;
  }
}

async function confirmRemove() {
  savingRemove.value = true;
  try {
    const response = await fetchNui("RemoveShopItem", { Id: removing.value.Id });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível remover." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    removing.value = null;
    await load();
  } finally {
    savingRemove.value = false;
  }
}

async function markDelivered(order) {
  const response = await fetchNui("MarkDelivered", { Id: order.Id });

  if (!response?.Success) {
    notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível marcar." });
    return;
  }

  await load();
}

/**
 * Catálogo agrupado por categoria, na mesma ordem que a loja apresenta ao
 * streamer. O servidor já ordena por categoria; aqui a divisão só ganha forma.
 */
const grouped = computed(() => {
  const groups = new Map();

  for (const item of items.value) {
    const name = item.Category || "Geral";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }

  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, list]) => ({ name, items: list }));
});

const pending = computed(() => orders.value.filter((order) => !order.Delivered));
const delivered = computed(() => orders.value.filter((order) => order.Delivered));

onMounted(() => {
  load();
  timer = setInterval(() => {
    if (panel.isOpen) load();
  }, 10000);
});

onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div class="size-full flex gap-6 overflow-hidden">
    <div class="flex-1 flex flex-col gap-3 overflow-hidden">
      <div class="flex items-center justify-between gap-4 shrink-0">
        <p class="text-xs uppercase tracking-widest font-bold text-white/40">
          Catálogo · {{ items.length }}
        </p>
        <button
          type="button"
          :class="[
            'flex items-center gap-2 py-2 px-4 rounded-md text-sm font-bold transition-colors',
            theme.grayscale
              ? 'bg-white text-from hover:bg-neutral-300'
              : 'bg-main text-mainText hover:bg-mainHover',
          ]"
          @click="openEdit(null)"
        >
          <Plus class="size-4 min-w-4" />
          <span>Nova recompensa</span>
        </button>
      </div>

      <Empty v-if="items.length === 0" text="Nenhuma recompensa cadastrada." />

      <!-- Agrupado por categoria, que é como a loja se apresenta ao streamer: sem isso, a mesma
           divisão que o jogador vê ficava invisível para quem a configura. -->
      <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-4">
        <div v-for="group in grouped" :key="group.name" class="space-y-1.5">
          <p class="text-xs uppercase tracking-widest font-bold text-white/30 px-1">
            {{ group.name }} · {{ group.items.length }}
          </p>

          <!-- Colunas fixas em vez de texto corrido: "estoque ilimitado · máx. 1 por jogador"
               mudava de comprimento a cada linha e não dava para comparar dois itens de relance. -->
          <div
            v-for="item in group.items"
            :key="item.Id"
            :class="[
              'flex items-center gap-4 py-2.5 px-4 rounded-md ring-1 bg-white/5',
              item.Enabled ? 'ring-white/5' : 'ring-amber-400/20 opacity-60',
            ]"
          >
            <img
              v-if="getItemImage(item.Item)"
              :src="getItemImage(item.Item)"
              class="size-9 min-w-9 object-contain"
            />
            <Shop v-else class="size-9 min-w-9 p-1.5 text-white/15" />

            <p class="flex-1 min-w-0 text-sm font-semibold flex items-center gap-2">
              <span class="truncate">{{ item.Amount }}x {{ getItemName(item.Item) }}</span>
              <span
                v-if="!item.Enabled"
                class="shrink-0 py-0.5 px-1.5 rounded text-[0.6rem] font-bold bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/20"
              >
                OCULTO
              </span>
            </p>

            <span
              v-tooltip="item.Stock < 0 ? 'Estoque ilimitado' : `${item.Stock} unidade(s) em estoque`"
              class="w-20 shrink-0 flex items-center gap-1.5 text-xs text-white/50"
            >
              <Stock class="size-3.5 min-w-3.5" />
              <Infinity v-if="item.Stock < 0" class="size-3.5" />
              <span v-else :class="item.Stock === 0 ? 'text-red-400 font-semibold' : ''">
                {{ item.Stock }}
              </span>
            </span>

            <span
              v-tooltip="
                item.PerPlayer > 0
                  ? `Máximo de ${item.PerPlayer} unidade(s) por jogador`
                  : 'Sem limite por jogador'
              "
              class="w-16 shrink-0 flex items-center gap-1.5 text-xs text-white/50"
            >
              <Limit class="size-3.5 min-w-3.5" />
              <Infinity v-if="item.PerPlayer === 0" class="size-3.5" />
              <span v-else>{{ item.PerPlayer }}</span>
            </span>

            <span
              v-tooltip="'Custo em pontos'"
              :class="[
                'w-20 shrink-0 flex items-center justify-end gap-1.5 text-sm font-bold',
                theme.grayscale ? 'text-white' : 'text-main',
              ]"
            >
              <Points class="size-4" />{{ formatNumber(item.Cost) }}
            </span>

            <div class="flex items-center gap-1.5 shrink-0">
              <ActionButton type="edit" :icon="Edit" tooltip="Editar recompensa" @click="openEdit(item)" />
              <ActionButton type="destroy" tooltip="Remover recompensa" @click="removing = item" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="w-[22rem] shrink-0 flex flex-col gap-3 overflow-hidden border-l border-white/5 pl-6">
      <Empty v-if="orders.length === 0" text="Nenhum resgate ainda." />

      <!-- Pendentes separados dos entregues: misturados, a fila que exige ação do admin ficava
           enterrada num histórico que não exige nada. -->
      <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-4">
        <div v-if="pending.length > 0" class="space-y-1.5">
          <p class="text-xs uppercase tracking-widest font-bold text-amber-400 px-1">
            Aguardando entrega · {{ pending.length }}
          </p>
          <div
            v-for="order in pending"
            :key="order.Id"
            class="flex items-center gap-3 py-2.5 px-4 rounded-md ring-1 ring-amber-400/20 bg-amber-400/[0.06]"
          >
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold truncate">
                <span v-if="order.Quantity > 1">{{ order.Quantity }}x </span>{{ order.Item }}
              </p>
              <p class="text-xs text-white/40 truncate">
                {{ order.Name }} · #{{ order.Passport }} · {{ formatRelative(order.CreatedAt) }}
              </p>
            </div>
            <ActionButton
              type="edit"
              :icon="Check"
              tooltip="Marcar como entregue"
              @click="markDelivered(order)"
            />
          </div>
        </div>

        <div v-if="delivered.length > 0" class="space-y-1.5">
          <p class="text-xs uppercase tracking-widest font-bold text-white/30 px-1">
            Entregues · {{ delivered.length }}
          </p>
          <div
            v-for="order in delivered"
            :key="order.Id"
            class="flex items-center gap-3 py-2 px-4 rounded-md ring-1 ring-white/5 bg-white/5"
          >
            <Check v-tooltip="'Entregue'" class="size-4 min-w-4 text-emerald-400/60" />
            <div class="min-w-0 flex-1">
              <p class="text-xs font-semibold truncate">
                <span v-if="order.Quantity > 1">{{ order.Quantity }}x </span>{{ order.Item }}
              </p>
              <p class="text-[0.65rem] text-white/30 truncate">
                {{ order.Name }} · #{{ order.Passport }} · {{ formatRelative(order.CreatedAt) }}
              </p>
            </div>
            <span class="text-xs text-white/30 shrink-0">-{{ formatNumber(order.Cost) }}</span>
          </div>
        </div>
      </div>
    </div>

    <Dialog
      :show="!!editing"
      :title="editing?.Id ? 'Editar recompensa' : 'Nova recompensa'"
      :icon="Shop"
      confirm-text="Salvar"
      :loading="saving"
      :confirm-disabled="!editing?.Item"
      @close="editing = null"
      @confirm="confirmEdit"
    >
      <div v-if="editing" class="space-y-4 text-left">
        <div class="space-y-2">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40">Recompensa</p>
          <!-- A recompensa É o item: nome, descrição e imagem saem do catálogo do vRP. Cadastrá-los
               à mão seria manter uma segunda cópia do catálogo, que envelheceria sozinha. -->
          <ItemSelect v-model="editing.Item" :catalog="itemCatalog" label="Item" />
          <div class="grid grid-cols-2 gap-3">
            <Input v-model="editing.Amount" label="Unidades por resgate" number step="1" :number-min="1" />
            <Input v-model="editing.Category" label="Categoria" placeholder="Geral" :max="32" />
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40">Resgate</p>
          <div class="grid grid-cols-2 gap-3">
            <Input v-model="editing.Cost" label="Custo em pontos" number step="1" :number-min="0" />
            <Input v-model="editing.PerPlayer" label="Limite por jogador" number step="1" :number-min="0" />
          </div>
          <small class="block text-white/40 text-xs px-1">
            Limite 0 não restringe. Ele conta unidades, não resgates — levar 3 de uma vez pesa o
            mesmo que resgatar 3 vezes.
          </small>
        </div>

        <div class="space-y-2">
          <p class="text-xs uppercase tracking-widest font-bold text-white/40">Disponibilidade</p>
          <!-- Estoque e as caixas que o governam lado a lado: separá-los deixava o campo
               desabilitado sem explicação visível do porquê. -->
          <div class="grid grid-cols-2 gap-3">
            <Input
              v-model="editing.Stock"
              label="Estoque"
              placeholder="Ilimitado"
              number
              step="1"
              :number-min="0"
              :disabled="editing.Unlimited"
            />
            <div class="flex flex-col justify-center gap-2.5 px-1">
              <Checkbox v-model="editing.Unlimited" label="Estoque ilimitado" />
              <Checkbox v-model="editing.Enabled" label="Disponível na loja" />
            </div>
          </div>
        </div>
      </div>
    </Dialog>

    <Dialog
      :show="!!removing"
      title="Remover recompensa"
      :icon="Trash"
      confirm-text="Remover"
      :loading="savingRemove"
      @close="removing = null"
      @confirm="confirmRemove"
    >
      <p class="text-sm text-white/60 text-center">
        Remover <b>{{ removing?.Name }}</b> do catálogo? Os resgates já feitos são preservados — eles
        são o débito do saldo, e apagá-los devolveria pontos já gastos.
      </p>
    </Dialog>
  </div>
</template>
