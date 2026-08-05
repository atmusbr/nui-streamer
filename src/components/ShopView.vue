<script setup>
/**
 * Loja de recompensas do streamer, no mesmo formato da loja do menu de pause:
 * painel de detalhe à esquerda, abas de categoria e vitrine em grade à direita.
 * Quem já comprou gemas no pause reconhece a tela de imediato.
 *
 * O que se gasta aqui é o SALDO, não a pontuação do ranking — são coisas
 * distintas de propósito, e a confusão seria natural (as duas nascem da mesma
 * transmissão):
 *
 *   Pontuação  soma da janela móvel, define a hierarquia, nunca é gasta
 *   Saldo      tudo que já foi ganho menos tudo que já foi resgatado
 *
 * Se comprar consumisse a pontuação, resgatar um item rebaixaria o streamer.
 * O saldo fica no cabeçalho do painel (StreamerView), como a contagem de gemas
 * fica no PageTitle do pause.
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme, getItemImage, getItemName, getItemDef } from "@stores/theme";
import { panel, setData, pushDialog, popDialog } from "@stores/panel";
import { formatNumber, formatRelative } from "@utils/format";
import Container from "@components/Container.vue";
import Empty from "@components/Empty.vue";
import Dialog from "@components/Dialog.vue";
import Points from "@icons/Points.vue";
import Shop from "@icons/Shop.vue";
import Delivery from "@icons/Delivery.vue";
import Check from "@icons/Check.vue";
import ChevronLeft from "@icons/ChevronLeft.vue";
import ChevronRight from "@icons/ChevronRight.vue";

const ORDERS = "__orders";

const items = ref([]);
const orders = ref([]);
const selectedId = ref(null);
const activeCategory = ref("Todos");
const amountRaw = ref(1);
const dialog = ref(false);
const saving = ref(false);

let timer = null;

watch(dialog, (value) => (value ? pushDialog() : popDialog()));

async function load() {
  const response = (await fetchNui("Shop", {})) || {};
  items.value = Array.isArray(response.Items) ? response.Items : [];
  orders.value = Array.isArray(response.Orders) ? response.Orders : [];
  // O saldo vive no store porque quem o exibe é o cabeçalho, não esta tela.
  panel.balance = response.Balance || 0;
}

const balance = computed(() => panel.balance);

const categories = computed(() => {
  const found = [...new Set(items.value.map((item) => item.Category || "Geral"))].sort();
  // "Todos" só faz sentido quando há mais de uma categoria para separar.
  return found.length > 1 ? ["Todos", ...found] : found;
});

const showOrders = computed(() => activeCategory.value === ORDERS);

const filtered = computed(() =>
  activeCategory.value === "Todos" || showOrders.value
    ? items.value
    : items.value.filter((item) => (item.Category || "Geral") === activeCategory.value),
);

const selected = computed(() => items.value.find((item) => item.Id === selectedId.value) || null);

/** Quanto ainda dá para levar deste item, considerando estoque e limite pessoal. */
const maxAmount = computed(() => {
  const item = selected.value;
  if (!item) return 1;

  let limit = 99;
  if (item.Stock >= 0) limit = Math.min(limit, item.Stock);
  if (item.PerPlayer > 0) limit = Math.min(limit, Math.max(item.PerPlayer - item.Taken, 0));

  return Math.max(limit, 1);
});

const amount = computed(() => {
  const parsed = parseInt(String(amountRaw.value).replace(/\D/g, ""), 10);
  return Math.min(Math.max(Number.isNaN(parsed) ? 1 : parsed, 1), maxAmount.value);
});

const total = computed(() => (selected.value?.Cost || 0) * amount.value);

/**
 * Por que não dá para resgatar agora. Devolver o motivo (e não só um booleano)
 * permite explicá-lo no tooltip do botão — um botão cinza sem justificativa é o
 * tipo de coisa que vira ticket de suporte.
 */
const blocker = computed(() => {
  const item = selected.value;
  if (!item) return "Selecione uma recompensa";
  if (!item.Enabled) return "Esta recompensa está indisponível";
  if (item.Stock === 0) return "Esgotado";
  if (item.PerPlayer > 0 && item.Taken >= item.PerPlayer) return "Você já atingiu o limite";
  if (balance.value < total.value) {
    return `Faltam ${formatNumber(total.value - balance.value)} pontos`;
  }
  return null;
});

/** O que o jogador leva, já multiplicado pela quantidade escolhida. */
const delivery = (item, quantity = 1) =>
  item ? `${item.Amount * quantity}x ${getItemName(item.Item)}` : "";

const pending = computed(() => orders.value.filter((order) => !order.Delivered).length);

function select(item) {
  selectedId.value = item.Id;
  amountRaw.value = 1;
}

const increment = () => (amountRaw.value = Math.min(amount.value + 1, maxAmount.value));
const decrement = () => (amountRaw.value = Math.max(amount.value - 1, 1));
const onBlur = () => (amountRaw.value = amount.value);

async function confirmBuy() {
  saving.value = true;
  try {
    const response = await fetchNui("Buy", { Id: selectedId.value, Amount: amount.value });

    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível resgatar." });
      return;
    }

    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    dialog.value = false;
    amountRaw.value = 1;
    await load();
    // O saldo também aparece no dashboard; recarregar mantém os dois iguais.
    setData(await fetchNui("Refresh", {}));
  } finally {
    saving.value = false;
  }
}

function onImageError(event) {
  event.target.style.display = "none";
}

onMounted(() => {
  load();
  timer = setInterval(() => {
    if (panel.isOpen) load();
  }, 10000);
});

onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div class="flex-1 flex items-stretch gap-4 overflow-hidden">
    <Container class="w-80 min-w-80 flex flex-col items-center text-center py-8 px-6 overflow-hidden">
      <!-- Troca de item com fade curto: sem isso a imagem, o nome e a descrição mudam todos no
           mesmo quadro e o painel "pisca". A chave é o id, então trocar de item reanima; mexer na
           quantidade do mesmo item, não. -->
      <Transition name="fade-fast" mode="out-in">
      <div v-if="selected" :key="selected.Id" class="flex-1 w-full flex flex-col items-center">
        <Container class="size-28 min-h-28 p-2.5 flex items-center justify-center">
          <img
            v-if="getItemImage(selected.Item)"
            :src="getItemImage(selected.Item)"
            class="w-full h-full object-contain"
            @error="onImageError"
          />
          <Shop v-else class="size-12 text-white/15" />
        </Container>

        <div class="relative -mt-3 rounded bg-from/70 py-1 px-4 flex items-center gap-2">
          <div :class="['flex items-center gap-1.5', theme.grayscale ? 'text-white' : 'text-main']">
            <Points class="size-3.5" />
            <p>{{ formatNumber(selected.Cost) }}</p>
          </div>
        </div>

        <p class="mt-4 text-xl font-semibold">{{ getItemName(selected.Item) }}</p>
        <p class="mt-1 text-xs text-white/30">
          {{ delivery(selected, amount) }}
          <template v-if="selected.Stock >= 0"> · {{ selected.Stock }} em estoque</template>
          <template v-if="selected.PerPlayer > 0">
            · {{ selected.Taken }}/{{ selected.PerPlayer }} resgatados
          </template>
        </p>

        <div class="my-6 w-6 h-1 rounded bg-white/5" />

        <!-- A descrição vem do catálogo do vRP e traz marcação (<br>, tags de raridade), então
             precisa de v-html — o mesmo que a loja do pause faz. -->
        <div
          class="flex-1 w-full text-white/50 overflow-hidden overflow-y-auto scrollbar-hide"
          v-html="getItemDef(selected.Item)?.Description || ''"
        />

        <!-- O contador some quando não há o que contar (estoque ou limite pessoal de 1). No pause
             ele é fixo porque lá nenhum item tem limite por jogador; aqui teria, com frequência,
             os dois botões desabilitados e o valor travado em 1 — um controle morto ocupando 56px
             dos 270 da coluna, que é o que espremia o botão de confirmar. -->
        <div class="mt-6 flex items-stretch gap-4 w-full h-14 min-h-14 max-h-14">
          <Container v-if="maxAmount > 1" class="flex-1 min-w-0 h-full flex items-stretch p-2.5 gap-2.5">
            <button
              type="button"
              :class="[
                'disabled:cursor-not-allowed h-full rounded-md aspect-square flex items-center justify-center bg-white/[0.025] ring-1 ring-white/5 text-white/10 transition',
                theme.grayscale
                  ? 'hover:bg-white hover:ring-white hover:text-from'
                  : 'hover:bg-main hover:ring-main hover:text-mainText',
              ]"
              :disabled="amount <= 1"
              @click="decrement"
            >
              <ChevronLeft class="size-3" />
            </button>
            <input
              v-model="amountRaw"
              type="text"
              class="min-w-2 flex-1 bg-transparent text-center font-semibold"
              v-maska="'#####'"
              @blur="onBlur"
            />
            <button
              type="button"
              :class="[
                'disabled:cursor-not-allowed h-full rounded-md aspect-square flex items-center justify-center bg-white/[0.025] ring-1 ring-white/5 text-white/10 transition',
                theme.grayscale
                  ? 'hover:bg-white hover:ring-white hover:text-from'
                  : 'hover:bg-main hover:ring-main hover:text-mainText',
              ]"
              :disabled="amount >= maxAmount"
              @click="increment"
            >
              <ChevronRight class="size-3" />
            </button>
          </Container>

          <button
            type="button"
            v-tooltip="blocker || `Resgatar por ${formatNumber(total)} pontos`"
            :class="[
              'cursor-pointer shrink-0 rounded-md ring-1 transition-colors flex items-center justify-center gap-2 font-bold disabled:opacity-40 disabled:cursor-not-allowed',
              maxAmount > 1 ? 'w-14 min-w-14 max-w-14' : 'flex-1',
              theme.grayscale
                ? 'text-white bg-white/10 ring-white/10 hover:bg-white hover:text-from'
                : 'text-main bg-main/10 ring-main/10 hover:bg-main hover:text-mainText',
            ]"
            :disabled="!!blocker"
            @click="dialog = true"
          >
            <Check class="size-5" />
            <span v-if="maxAmount <= 1" class="text-sm truncate">{{ blocker || "Resgatar" }}</span>
          </button>
        </div>
      </div>

      <div v-else key="empty" class="size-full flex items-center justify-center text-white/50">
        Selecione um item ao lado
      </div>
      </Transition>
    </Container>

    <div class="flex-1 flex flex-col items-stretch gap-2 overflow-hidden">
      <div class="flex items-center flex-wrap gap-2 shrink-0">
        <Container
          v-for="category in categories"
          :key="category"
          :class="[
            'py-2 px-4 cursor-pointer transition',
            activeCategory === category
              ? theme.grayscale
                ? '!bg-white/30 !ring-white/50'
                : '!bg-main/30 !ring-main/50'
              : theme.grayscale
                ? 'hover:bg-white/10 hover:ring-white/50'
                : 'hover:bg-main/10 hover:ring-main/50',
          ]"
          @click="activeCategory = category"
        >
          {{ category }}
        </Container>

        <!-- Saldo e histórico na ponta direita da mesma fileira: são controles da loja, não do
             painel, e aqui ficam colados na vitrine que eles descrevem. -->
        <div class="flex items-center gap-2 ml-auto">
          <Container
            v-tooltip="'Saldo para resgates — resgatar não mexe no seu nível'"
            :class="[
              'py-2 px-4 flex items-center gap-2 font-bold',
              theme.grayscale ? '!bg-white/10 !ring-white/20 text-white' : '!bg-main/10 !ring-main/20 text-main',
            ]"
          >
            <Points class="size-4 min-w-4" />
            <span>{{ formatNumber(balance) }}</span>
          </Container>

          <!-- Histórico troca o conteúdo da grade, igual a uma categoria — por isso é um botão do
               mesmo formato, e não um painel à parte. -->
          <Container
            :class="[
              'py-2 px-4 cursor-pointer transition flex items-center gap-2',
              showOrders
                ? theme.grayscale
                  ? '!bg-white/30 !ring-white/50'
                  : '!bg-main/30 !ring-main/50'
                : theme.grayscale
                  ? 'hover:bg-white/10 hover:ring-white/50'
                  : 'hover:bg-main/10 hover:ring-main/50',
            ]"
            @click="activeCategory = ORDERS"
          >
            <Delivery class="size-4 min-w-4" />
            <span>Meus resgates</span>
            <span
              v-if="pending > 0"
              v-tooltip="'Aguardando entrega de um administrador'"
              class="py-0.5 px-1.5 rounded text-xs bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/20"
            >
              {{ pending }}
            </span>
          </Container>
        </div>
      </div>

      <template v-if="showOrders">
        <Empty v-if="orders.length === 0" text="Você ainda não resgatou nada." />
        <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-2">
          <Container v-for="order in orders" :key="order.Id" class="flex items-center gap-3 py-2.5 px-4">
            <component
              :is="order.Delivered ? Check : Delivery"
              v-tooltip="order.Delivered ? 'Entregue' : 'Aguardando entrega de um administrador'"
              :class="['size-4 min-w-4', order.Delivered ? 'text-emerald-400' : 'text-amber-400']"
            />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold truncate">
                <span v-if="order.Quantity > 1">{{ order.Quantity }}x </span>{{ order.Name }}
              </p>
              <p class="text-xs text-white/30">{{ formatRelative(order.CreatedAt) }}</p>
            </div>
            <span class="text-sm text-white/40 shrink-0">-{{ formatNumber(order.Cost) }}</span>
          </Container>
        </div>
      </template>

      <Empty v-else-if="filtered.length === 0" text="Não há nenhuma recompensa para ser exibida." />

      <TransitionGroup
        v-else
        name="fade-fast"
        tag="div"
        class="flex-1 overflow-hidden overflow-y-auto grid grid-cols-7 auto-rows-min gap-2.5 scrollbar-hide"
      >
        <Container
          v-for="item in filtered"
          :key="item.Id"
          v-tooltip="delivery(item)"
          :class="[
            'aspect-square flex items-center justify-center relative cursor-pointer transition',
            item.Id === selectedId
              ? theme.grayscale
                ? '!bg-white/30 !ring-white/50'
                : '!bg-main/30 !ring-main/50'
              : theme.grayscale
                ? 'hover:bg-white/20 hover:ring-white/50'
                : 'hover:bg-main/20 hover:ring-main/50',
            // Sem saldo o item continua clicável (dá para ver o que é), mas apagado.
            balance < item.Cost || item.Stock === 0 ? 'opacity-40' : '',
          ]"
          @click="select(item)"
        >
          <div
            v-if="item.Stock === 0 || !item.Enabled"
            class="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-center py-1 px-2 rounded-b text-xs bg-from/50 text-white/50"
          >
            {{ item.Stock === 0 ? "ESGOTADO" : "DESATIVADO" }}
          </div>

          <img
            v-if="getItemImage(item.Item)"
            :src="getItemImage(item.Item)"
            loading="lazy"
            class="relative z-0 w-20 h-20 mb-2 object-contain"
            @error="onImageError"
          />
          <Shop v-else class="relative z-0 size-12 mb-2 text-white/15" />

          <div class="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center justify-center gap-2">
            <div class="flex items-center gap-1 text-sm">
              <Points class="size-2.5" />
              <p>{{ formatNumber(item.Cost) }}</p>
            </div>
          </div>
        </Container>
      </TransitionGroup>
    </div>

    <Dialog
      :show="dialog && !!selected"
      title="Loja"
      :icon="Shop"
      confirm-text="Resgatar"
      :loading="saving"
      @close="dialog = false"
      @confirm="confirmBuy"
    >
      <div v-if="selected" class="flex flex-col items-center text-center">
        <p class="text-xl font-semibold">{{ getItemName(selected.Item) }}</p>

        <Container class="size-28 min-h-28 p-2.5 mt-5 relative flex items-center justify-center">
          <p class="absolute top-2 right-2 text-xs text-white/50">x{{ selected.Amount * amount }}</p>
          <img
            v-if="getItemImage(selected.Item)"
            :src="getItemImage(selected.Item)"
            class="w-full h-full object-contain"
            @error="onImageError"
          />
          <Shop v-else class="size-12 text-white/15" />
        </Container>

        <div class="relative -mt-3 rounded bg-black/50 py-1 px-4 flex items-center gap-1.5">
          <Points :class="['size-3.5', theme.grayscale ? 'text-white' : 'text-main']" />
          <p :class="theme.grayscale ? 'text-white' : 'text-main'">{{ formatNumber(total) }}</p>
        </div>

        <p class="mt-8 text-white/50">Deseja realmente finalizar esse resgate?</p>
        <p class="mt-1 text-xs text-white/30">
          Seu saldo passa a ser {{ formatNumber(balance - total) }}.
        </p>
      </div>
    </Dialog>
  </div>
</template>
