<script setup>
import { onMounted, ref } from "vue";
import fetchNui from "@utils/fetchNui";
import PageTitle from "@components/PageTitle.vue";
import Card from "@components/Card.vue";
import Badge from "@components/Badge.vue";
import Empty from "@components/Empty.vue";
import Loading from "@components/Loading.vue";
import Dialog from "@components/Dialog.vue";
import Bank from "@icons/Bank.vue";

const numberFormat = new Intl.NumberFormat("pt-BR");
const formatNumber = (value) => numberFormat.format(value);

const loading = ref(true);
const points = ref(0);
const items = ref([]);
const dialog = ref({ show: false, item: null });
const buying = ref(false);

async function load() {
  loading.value = true;
  const response = await fetchNui("ShopList");
  points.value = response?.Points ?? 0;
  items.value = Array.isArray(response?.Items) ? response.Items : [];
  loading.value = false;
}

function available(item) {
  return (
    item.Remaining === null ||
    item.Remaining === undefined ||
    item.Remaining > 0
  );
}

function canBuy(item) {
  return points.value >= item.Price && available(item);
}

function openDialog(item) {
  if (canBuy(item) && !buying.value) dialog.value = { show: true, item };
}

function closeDialog() {
  if (!buying.value) dialog.value.show = false;
}

async function buy() {
  const item = dialog.value.item;
  if (!item || buying.value) return;
  buying.value = true;
  const success = await fetchNui("ShopBuy", { Id: item.Id });
  buying.value = false;
  if (success) {
    dialog.value.show = false;
    await load();
  }
}

onMounted(load);
</script>

<template>
  <div class="h-full flex flex-col gap-5 overflow-hidden">
    <PageTitle
      :icon="Bank"
      title="Loja"
      description="Troque seus pontos acumulados por recompensas."
    >
      <template #append>
        <div
          class="flex items-center gap-2 bg-white/[0.025] ring-1 ring-white/5 rounded-md py-2 px-4"
        >
          <span class="font-bold text-accept-background">
            {{ formatNumber(points) }}
          </span>
          <span class="text-white/40 text-sm">pontos</span>
        </div>
      </template>
    </PageTitle>

    <div v-if="loading" class="flex-1 flex items-center justify-center">
      <Loading text="Carregando loja..." />
    </div>
    <Empty
      v-else-if="items.length === 0"
      text="Nenhum item disponível no momento."
      class="flex-1"
    />
    <div
      v-else
      class="flex-1 overflow-y-auto scrollbar-hide grid grid-cols-3 gap-4 content-start pr-1"
    >
      <Card v-for="item in items" :key="item.Id">
        <div class="flex flex-col gap-2">
          <h3 class="font-semibold leading-tight">{{ item.Name }}</h3>
          <div class="flex items-center flex-wrap gap-1.5">
            <Badge
              v-if="item.Remaining !== null && item.Remaining !== undefined"
              :type="item.Remaining > 0 ? 'warning' : 'danger'"
              :text="
                item.Remaining > 0
                  ? `Restam ${formatNumber(item.Remaining)}`
                  : 'Esgotado'
              "
            />
            <Badge type="purple" :text="`${formatNumber(item.Price)} pts`" />
          </div>
        </div>
        <p class="text-sm text-white/60 flex-1">{{ item.Description }}</p>
        <button
          type="button"
          class="w-full rounded-md font-medium transition-all py-2 flex items-center justify-center gap-2 bg-accept-background text-accept-letter not-disabled:cursor-pointer not-disabled:hover:brightness-110 not-disabled:active:scale-95 disabled:opacity-40"
          :disabled="!canBuy(item)"
          @click="openDialog(item)"
        >
          {{ available(item) ? "Comprar" : "Esgotado" }}
        </button>
      </Card>
    </div>

    <Dialog
      :show="dialog.show"
      title="Confirmar Compra"
      :icon="Bank"
      confirm-text="Confirmar"
      :loading="buying"
      @close="closeDialog"
      @confirm="buy"
    >
      <div v-if="dialog.item" class="text-sm text-white/70">
        <p>
          Comprar
          <span class="font-semibold text-white">{{ dialog.item.Name }}</span>
          por
          <span class="font-semibold text-accept-background">
            {{ formatNumber(dialog.item.Price) }} pontos </span
          >?
        </p>
      </div>
    </Dialog>
  </div>
</template>
